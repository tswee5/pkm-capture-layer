"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/components/app/AppData";
import { Dialog } from "@/components/app/Dialog";
import { folderHref } from "@/components/app/FolderTree";
import { NoteHistory } from "@/components/app/NoteHistory";
import { MenuItem, Popover } from "@/components/app/Popover";
import { send } from "@/components/app/send";
import { NoteEditor, type NoteEditorHandle } from "@/components/editor/NoteEditor";
import { FolderList } from "@/components/FolderPicker";
import { NoteBody } from "@/components/NoteBody";
import { TagChips, TagPicker } from "@/components/TagPicker";
import { draftStore, NOT_SAVED } from "@/lib/editor/drafts";
import { NoteSaver, type NoteText, type SaveRequest, type SaveResult, type SaveState } from "@/lib/editor/noteSaver";
import { shownText } from "@/lib/editor/noteText";
import { formatSavedDate } from "@/lib/feedDates";
import { pathLabel, pathTo } from "@/lib/folderTree";
import { deriveNoteTitle } from "@/lib/noteTitle";
import { isSourceTag } from "@/lib/tags";
import type { Article } from "@/types";

const WIDE_DIALOG = "h-dvh max-h-none w-full md:m-auto md:h-fit md:max-h-[80dvh] md:w-2xl md:rounded-card md:border md:border-border";

type StoredNote = Pick<Article, "headline" | "personal_notes" | "note_revision">;
const shown = (note: StoredNote) => ({ ...shownText(note), revision: note.note_revision });

// Saves of a note run one at a time even if it's closed and opened again
// quickly. `confirmed` is the last revision this page itself wrote.
const inFlight = new Map<string, Promise<unknown>>();
const confirmed = new Map<string, number>();

async function saveNote(id: string, folder_id: string | null, request: SaveRequest) {
  await inFlight.get(id);
  const run = async (base: number | null): Promise<SaveResult & { note?: Article }> => {
    const text = { title: request.title, body: request.body };
    const payload =
      base === null ? { id, ...text, folder_id } : { ...text, base_revision: base, keep_current: request.keepCurrent };
    // Browsers only allow about 64 KB to be sent while a page closes.
    const options = { keepalive: request.body.length < 15000 };
    const { data, ...failed } = base === null
      ? await send<Article>("/api/notes", "POST", payload, options)
      : await send<Article>(`/api/notes/${id}`, "PATCH", payload, options);
    if (data) {
      confirmed.set(id, data.note_revision);
      return { ok: true, revision: data.note_revision, note: data };
    }
    const current = (failed as { details?: { current?: StoredNote } }).details?.current;
    if (!current) return { ok: false, error: failed.error ?? "server error" };
    // Our own earlier save, whose answer came after the note was reopened.
    if (current.note_revision === confirmed.get(id) && current.note_revision !== base) return run(current.note_revision);
    return { ok: false, conflict: shown(current) };
  };
  const result = run(request.base);
  inFlight.set(id, result.catch(() => null));
  return result;
}

// An open note. Always editable, and saves itself.
export function NotePage({ note, onPurge }: { note: Article; onPurge: () => void }) {
  const app = useAppData();
  const { noteStarted, noteChanged } = app;
  const router = useRouter();
  const editor = useRef<NoteEditorHandle>(null);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const history = useRef<HTMLDialogElement>(null);
  const otherVersion = useRef<HTMLDialogElement>(null);
  const isLocal = note.note_revision === NOT_SAVED;

  const [first] = useState(() => {
    const saved = isLocal ? null : shown(note);
    const draft = draftStore(note.id).read();
    return { saved, text: (draft ?? saved ?? { title: "", body: "" }) as NoteText };
  });
  const [title, setTitle] = useState(first.text.title);
  const [state, setState] = useState<SaveState>({ status: "saved" });
  const [everSaved, setEverSaved] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // The newest title and text, for saves that happen later.
  const latest = useRef({ title: first.text.title, body: (): string => first.text.body });

  const [saver] = useState(() => new NoteSaver({
    saved: first.saved,
    drafts: draftStore(note.id),
    folderId: note.folder_id,
    onState: setState,
    send: async (request) => {
      // A note that isn't on the server yet is listed from here on, so it can
      // be found again if this fails.
      if (request.base === null) {
        const text = { headline: request.title.trim() || deriveNoteTitle(request.body), personal_notes: request.body };
        noteStarted({ ...note, ...text });
        noteChanged(note.id, text);
      }
      const result = await saveNote(note.id, note.folder_id, request);
      if (result.ok && result.note) {
        const { headline, personal_notes, note_revision, note_edited_at, feed_hidden, last_captured_at } = result.note;
        noteChanged(note.id, { headline, personal_notes, note_revision, note_edited_at, feed_hidden, last_captured_at });
        setEverSaved(true);
      }
      return result;
    },
  }));

  const edited = () => {
    const now = { ...latest.current };
    saver.edit(() => ({ title: now.title, body: now.body() }));
  };
  const show = (text: NoteText) => {
    latest.current = { title: text.title, body: () => text.body };
    setTitle(text.title);
    editor.current?.show(text.body);
  };

  useEffect(() => {
    saver.start();
    const refresh = async () => {
      if (document.visibilityState === "hidden") return;
      const { data } = await send<Article>(`/api/notes/${note.id}`);
      const newer = data && saver.receive(shown(data));
      if (!newer) return;
      latest.current = { title: newer.title, body: () => newer.body };
      setTitle(newer.title);
      editor.current?.show(newer.body);
      const { headline, personal_notes, note_revision, note_edited_at } = data;
      noteChanged(note.id, { headline, personal_notes, note_revision, note_edited_at });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void saver.flush();
      else if (first.saved) void refresh();
    };
    const onLeave = () => void saver.flush();
    if (first.saved) void refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("online", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("online", onLeave);
      void saver.stop();
    };
  }, [saver, note.id, first, noteChanged]);

  // A new note starts in the title. Later ones never pull up the keyboard.
  const startEmpty = isLocal && !first.text.title && !first.text.body;
  useEffect(() => {
    if (startEmpty) titleField.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, []);

  const remove = async () => {
    await saver.flush();
    if (saver.state.status === "error" || saver.state.status === "conflict") {
      app.say("This note has text that isn't saved yet, so it wasn't deleted", { error: true });
      return;
    }
    onPurge();
  };
  const removeLocal = () => {
    if (latest.current.body().trim() && !window.confirm("This note was never saved. Delete it for good?")) return;
    saver.discard();
    app.forgetLocalNote(note.id);
    router.replace(folderHref(note.folder_id ?? "general"));
  };
  const keepOtherThenUseIt = async () => {
    setBusy(true);
    const { error } = await send(`/api/notes/${note.id}/versions`, "POST", {
      title: latest.current.title || "Untitled",
      body: latest.current.body(),
    });
    setBusy(false);
    if (error !== null) return app.say(`Couldn't keep a copy of your version: ${error}`, { error: true });
    const text = saver.useTheirs();
    if (!text) return;
    show(text);
    app.say("Your version is in this note's history");
  };
  const restore = async (version: NoteText) => {
    await saver.replace(version);
    if (saver.state.status !== "saved") {
      app.say("Couldn't restore it, because the note isn't saved yet", { error: true });
      return;
    }
    show(version);
    history.current?.close();
    app.say("Restored. The text it replaced is in the history");
  };

  const topics = (note.topics ?? []).filter((t) => !isSourceTag(t));
  const name = title.trim() || (note.headline === "Untitled note" ? "New note" : note.headline);
  const crumb = "flex items-center hover:text-text-primary pointer-coarse:min-h-touch pointer-coarse:min-w-touch pointer-coarse:justify-center";
  const choice =
    "min-h-9 rounded-control border border-border px-3 text-sm font-medium text-text-primary hover:border-accent-text disabled:opacity-60 pointer-coarse:min-h-touch";

  return (
    <article className="flex flex-col gap-3">
      {/* Stays in view, so a problem with saving is noticed while typing. */}
      <div className="sticky -top-4 z-20 -mx-1 -mt-3 flex flex-col gap-2 bg-bg px-1 pb-1 lg:-top-8">
        <div className="flex min-h-touch items-center justify-between gap-3 text-xs text-text-secondary">
          {/* Phones have the folder in the back button instead. */}
          <nav aria-label="Breadcrumb" className="hidden min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 md:flex">
            <Link href="/notes" className={crumb}>Notes</Link>
            <span aria-hidden="true">/</span>
            {note.folder_id === null && <Link href={folderHref("general")} className={crumb}>General</Link>}
            {pathTo(app.folders, note.folder_id).map((f, i) => (
              <span key={f.id} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden="true">/</span>}
                <Link href={folderHref(f.id)} className={crumb}>{f.name}</Link>
              </span>
            ))}
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="max-w-56 truncate text-text-primary">{name}</span>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1 max-md:w-full max-md:justify-between">
            <p role="status">
              {state.status === "saving" || state.status === "unsaved" ? (
                "Saving…"
              ) : state.status === "error" ? (
                <>
                  <span className="text-purge-text">Couldn&apos;t save.</span>{" "}
                  <button onClick={() => saver.flush()} className="min-h-9 font-medium text-accent-text hover:underline pointer-coarse:min-h-touch">
                    Try again
                  </button>
                </>
              ) : state.status === "conflict" ? (
                <span className="text-purge-text">Not saved</span>
              ) : everSaved ? (
                "Saved"
              ) : isLocal ? (
                ""
              ) : note.note_edited_at ? (
                `Edited ${formatSavedDate(note.note_edited_at)}`
              ) : (
                `Added ${formatSavedDate(note.created_at)}`
              )}
            </p>
            <Popover
              label="Note options"
              button="⋯"
              buttonClass="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-lg text-text-secondary hover:bg-surface hover:text-text-primary"
            >
              {(close) => (
                <NoteMenu
                  note={note}
                  isLocal={isLocal}
                  close={close}
                  onHistory={() => {
                    void saver.flush();
                    setHistoryOpen(true);
                    history.current?.showModal();
                  }}
                  onDelete={isLocal ? removeLocal : remove}
                />
              )}
            </Popover>
          </div>
        </div>

        {state.status === "error" && (
          <p className="text-sm text-text-secondary">
            Your text is kept on this device, and saving will be tried again ({state.message}).
          </p>
        )}
        {state.status === "conflict" && (
          <div role="alert" className="flex flex-col gap-3 rounded-card border border-purge-text bg-surface p-4">
            <p className="text-sm">
              <strong className="font-semibold">This note was changed somewhere else.</strong> Nothing is lost: the version
              you don&apos;t pick goes into the note&apos;s history.
            </p>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => otherVersion.current?.showModal()} className={choice}>See the other version</button>
              <button disabled={busy} onClick={() => saver.keepMine()} className={choice}>Keep mine</button>
              <button disabled={busy} onClick={keepOtherThenUseIt} className={choice}>Use the other</button>
            </div>
          </div>
        )}

      </div>

      <textarea
        ref={titleField}
        value={title}
        rows={1}
        aria-label="Title"
        placeholder="Title (optional)"
        onChange={(e) => {
          const next = e.target.value.replace(/\n/g, " ");
          setTitle(next);
          latest.current = { ...latest.current, title: next };
          edited();
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const end = e.currentTarget.selectionStart === title.length;
          if (e.key === "Enter" || (e.key === "ArrowDown" && end)) {
            e.preventDefault();
            editor.current?.focus();
          }
        }}
        className="focus-quiet field-sizing-content w-full resize-none bg-transparent text-2xl font-semibold leading-snug text-text-primary outline-none wrap-anywhere placeholder:text-text-secondary"
      />

      {!isLocal && (
        <div className="flex flex-wrap items-center gap-2">
          <TagChips topics={topics} />
          <TagPicker
            selectedTagIds={new Set(topics.map((t) => t.id))}
            onToggleTag={(tag, selected) => app.toggleTag(note.id, tag, selected)}
          />
        </div>
      )}

      <NoteEditor
        ref={editor}
        initial={first.text.body}
        onEdit={(read) => {
          latest.current = { ...latest.current, body: read };
          edited();
        }}
        openNote={(href, newTab) => (newTab ? window.open(href, "_blank") : router.push(href))}
      />

      <Dialog ref={history} title="Version history" onClose={() => setHistoryOpen(false)} className={WIDE_DIALOG}>
        {historyOpen && <NoteHistory noteId={note.id} onRestore={restore} />}
      </Dialog>
      <Dialog ref={otherVersion} title="The other version" className={WIDE_DIALOG}>
        {state.status === "conflict" && (
          <>
            {state.theirs.title && <h3 className="mb-3 text-xl font-semibold wrap-anywhere">{state.theirs.title}</h3>}
            <NoteBody markdown={state.theirs.body} />
          </>
        )}
      </Dialog>
    </article>
  );
}

function NoteMenu({ note, isLocal, close, onHistory, onDelete }: {
  note: Article;
  isLocal: boolean;
  close: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  const { folders, moveItem } = useAppData();
  const [moving, setMoving] = useState(false);
  const then = (run: () => void) => () => {
    close();
    run();
  };
  if (moving) {
    return (
      <FolderList
        folders={folders}
        currentId={note.folder_id}
        onPick={(id) => {
          close();
          if (id !== note.folder_id) moveItem(note.id, id);
        }}
      />
    );
  }
  return (
    <>
      {!isLocal && (
        <>
          <MenuItem onClick={() => setMoving(true)}>
            <span className="min-w-0">
              Move to folder
              <span className="block truncate text-xs text-text-secondary">{pathLabel(folders, note.folder_id)}</span>
            </span>
          </MenuItem>
          <MenuItem onClick={then(onHistory)}>Version history</MenuItem>
        </>
      )}
      <MenuItem danger onClick={then(onDelete)}>Delete</MenuItem>
    </>
  );
}
