// Autosave for one open note. Plain logic with no React or browser calls, so
// every failure case can be tested. It guarantees:
//  - typed text is kept on this device until the server has confirmed it;
//  - one save runs at a time, and the newest text always ends up saved;
//  - nothing is written unless the text really changed;
//  - if the note changed elsewhere, saving stops until the user chooses.

export interface NoteText {
  title: string;
  body: string;
}

export interface Draft extends NoteText {
  base: number | null; // the revision it was typed over; null = not created yet
  folder_id?: string | null;
}

export interface DraftStore {
  read(): Draft | null;
  write(draft: Draft | null): void;
}

export type SaveResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: NoteText & { revision: number } }
  | { ok: false; conflict?: undefined; error: string };

export interface SaveRequest extends NoteText {
  base: number | null;
  keepCurrent: boolean;
}

export type SaveState =
  | { status: "saved" | "unsaved" | "saving" }
  | { status: "error"; message: string }
  | { status: "conflict"; theirs: NoteText & { revision: number } };

interface Options {
  saved: (NoteText & { revision: number }) | null; // null = a new note
  drafts: DraftStore;
  folderId?: string | null;
  send: (request: SaveRequest) => Promise<SaveResult>;
  onState: (state: SaveState) => void;
  wait?: number; // pause in typing before saving
  maxWait?: number; // longest to go without saving while typing
  retryAfter?: number[];
}

const same = (a: NoteText, b: NoteText) => a.title.trim() === b.title.trim() && a.body.trim() === b.body.trim();

export class NoteSaver {
  state: SaveState = { status: "saved" };
  private saved: NoteText & { revision: number | null };
  private read: (() => NoteText) | null = null; // latest text, read only when needed
  private timer: ReturnType<typeof setTimeout> | null = null;
  private firstUnsavedAt: number | null = null;
  private running: Promise<void> | null = null;
  private failures = 0;
  private keepCurrent = false;
  private stopped = false;
  private opened = 0;
  private readonly o: Required<Omit<Options, "folderId">> & Pick<Options, "folderId">;

  constructor(options: Options) {
    this.o = { wait: 1000, maxWait: 8000, retryAfter: [3000, 10000, 30000, 60000], ...options };
    this.saved = options.saved ?? { title: "", body: "", revision: null };
  }

  // Call when the note opens, and stop() when it closes. Returns text kept on
  // this device from last time, if it never reached the server.
  start(): NoteText | null {
    this.opened += 1;
    this.stopped = false;
    const draft = this.o.drafts.read();
    if (!draft) return null;
    if (same(draft, this.saved)) {
      if (this.saved.revision !== null) this.o.drafts.write(null);
      return null;
    }
    // Saving it compares this with the server's revision, so an outdated
    // draft turns into a question, not an overwrite.
    this.saved = { ...this.saved, revision: draft.base };
    const text = { title: draft.title, body: draft.body };
    this.edit(() => text);
    return text;
  }

  async stop(): Promise<void> {
    const opened = this.opened;
    await this.flush();
    if (this.opened !== opened) return; // opened again meanwhile
    this.stopped = true;
    this.clearTimer();
  }

  // The text changed. `read` is called later, only when it's needed.
  edit(read: () => NoteText) {
    if (this.stopped) return;
    this.read = read;
    this.firstUnsavedAt ??= Date.now();
    if (this.state.status === "conflict") return this.keepDraft();
    if (this.state.status !== "saving") this.setState({ status: "unsaved" });
    const left = Math.max(0, this.firstUnsavedAt + this.o.maxWait - Date.now());
    this.schedule(Math.min(this.o.wait, left));
  }

  // Copies unsaved text to this device.
  keepDraft() {
    if (!this.read || this.stopped) return;
    const text = this.read();
    if (same(text, this.saved)) return;
    this.o.drafts.write({ ...text, base: this.saved.revision, folder_id: this.o.folderId });
  }

  // Saves now, for example when leaving the page.
  async flush(): Promise<void> {
    this.keepDraft();
    this.clearTimer();
    while (this.running) await this.running;
    this.clearTimer();
    if (this.state.status !== "conflict" && !this.stopped) await this.run();
  }

  // The server's copy was fetched again. Returns the text to show if it's newer
  // and nothing is waiting to be saved; unsaved text is never replaced.
  receive(remote: NoteText & { revision: number }): NoteText | null {
    if (this.stopped || this.read || this.running || this.state.status === "conflict") return null;
    if (this.saved.revision !== null && remote.revision <= this.saved.revision) return null;
    this.saved = remote;
    return remote;
  }

  // After a conflict. Keeping mine puts the other version in the history first.
  async keepMine(): Promise<void> {
    if (this.state.status !== "conflict") return;
    this.saved = { ...this.state.theirs };
    this.keepCurrent = true;
    this.setState({ status: "unsaved" });
    await this.flush();
  }

  useTheirs(): NoteText | null {
    if (this.state.status !== "conflict") return null;
    this.saved = { ...this.state.theirs };
    this.settle();
    return { title: this.saved.title, body: this.saved.body };
  }

  // For restoring an old version: always keeps the replaced text.
  async replace(text: NoteText): Promise<void> {
    await this.flush();
    if (this.state.status === "conflict" || this.state.status === "error") return;
    this.keepCurrent = true;
    this.edit(() => text);
    await this.flush();
  }

  // For a note that was never saved: stop, and forget the local copy.
  discard() {
    this.stopped = true;
    this.clearTimer();
    this.o.drafts.write(null);
  }

  private run(): Promise<void> {
    this.running = this.save().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async save(): Promise<void> {
    const read = this.read;
    if (!read || this.stopped) return;
    const text = read();
    if (same(text, this.saved)) return this.settle();
    if (!text.title.trim() && !text.body.trim()) {
      // Nothing to save: a note needs some text. The last saved text stays.
      this.setState({ status: "unsaved" });
      return;
    }
    this.o.drafts.write({ ...text, base: this.saved.revision, folder_id: this.o.folderId });
    this.setState({ status: "saving" });
    const result = await this.o
      .send({ ...text, base: this.saved.revision, keepCurrent: this.keepCurrent })
      .catch((err): SaveResult => ({ ok: false, error: err instanceof Error ? err.message : "unknown error" }));
    if (this.stopped) return;

    if (result.ok) {
      this.failures = 0;
      this.keepCurrent = false;
      this.saved = { ...text, revision: result.revision };
      if (this.read === read || same(this.read!(), text)) return this.settle();
      // More was typed meanwhile.
      this.keepDraft();
      this.firstUnsavedAt = Date.now();
      this.setState({ status: "unsaved" });
      this.schedule(this.o.wait);
    } else if (result.conflict) {
      if (same(result.conflict, this.read!())) {
        this.saved = result.conflict;
        return this.settle();
      }
      this.clearTimer();
      this.keepDraft();
      this.setState({ status: "conflict", theirs: result.conflict });
    } else {
      this.setState({ status: "error", message: result.error });
      this.schedule(this.o.retryAfter[Math.min(this.failures++, this.o.retryAfter.length - 1)]);
    }
  }

  private settle() {
    this.read = null;
    this.firstUnsavedAt = null;
    this.clearTimer();
    this.o.drafts.write(null);
    this.setState({ status: "saved" });
  }

  private schedule(ms: number) {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.running) void this.run(); // otherwise its end schedules the next one
    }, ms);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private setState(state: SaveState) {
    this.state = state;
    this.o.onState(state);
  }
}
