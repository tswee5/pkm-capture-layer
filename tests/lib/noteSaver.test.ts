import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoteSaver, type Draft, type NoteText, type SaveRequest, type SaveResult } from "../../lib/editor/noteSaver";

const note = (body: string, title = "T"): NoteText => ({ title, body });

function setup(options: { saved?: (NoteText & { revision: number }) | null; draft?: Draft } = {}) {
  const store = { draft: options.draft ?? null as Draft | null };
  const sent: SaveRequest[] = [];
  const states: string[] = [];
  let reply: (request: SaveRequest) => Promise<SaveResult> = async (r) => ({ ok: true, revision: (r.base ?? -1) + 1 });
  const saver = new NoteSaver({
    saved: options.saved === undefined ? { ...note("one"), revision: 3 } : options.saved,
    drafts: { read: () => store.draft, write: (d) => { store.draft = d; } },
    send: (request) => { sent.push(request); return reply(request); },
    onState: (s) => states.push(s.status),
  });
  return { saver, store, sent, states, answer: (fn: typeof reply) => { reply = fn; } };
}
const type = (saver: NoteSaver, text: NoteText) => saver.edit(() => text);
const tick = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("autosave", () => {
  it("never writes when nothing was edited", async () => {
    const { saver, sent } = setup();
    await saver.flush();
    await tick(60000);
    type(saver, note("one "));
    await tick();
    expect(sent).toEqual([]);
  });
  it("saves once after a pause, based on the loaded revision", async () => {
    const { saver, sent, store } = setup();
    type(saver, note("one t"));
    await tick(500);
    type(saver, note("one two"));
    await tick(999);
    expect(sent).toHaveLength(0);
    await tick(1);
    expect(sent).toEqual([{ ...note("one two"), base: 3, keepCurrent: false }]);
    expect(saver.state.status).toBe("saved");
    expect(store.draft).toBeNull();
  });
  it("still saves during non-stop typing", async () => {
    const { saver, sent } = setup();
    for (let i = 0; i < 20; i++) {
      type(saver, note(`text ${i}`));
      await tick(500);
    }
    expect(sent.length).toBeGreaterThan(0);
  });
  it("saves text typed while a save is running, one at a time", async () => {
    const { saver, sent, answer } = setup();
    let finish!: (r: SaveResult) => void;
    answer(() => new Promise((resolve) => { finish = resolve; }));
    type(saver, note("a"));
    await tick();
    type(saver, note("ab"));
    await tick(5000);
    expect(sent).toHaveLength(1);
    finish({ ok: true, revision: 4 });
    await tick();
    expect(sent[1]).toMatchObject({ body: "ab", base: 4 });
    finish({ ok: true, revision: 5 });
    await tick(0);
    expect(saver.state.status).toBe("saved");
  });
  it("doesn't run two saves when leaving mid-save", async () => {
    const { saver, sent, answer } = setup();
    const finish: ((r: SaveResult) => void)[] = [];
    answer(() => new Promise((resolve) => { finish.push(resolve); }));
    type(saver, note("a"));
    await tick();
    type(saver, note("ab"));
    const left = saver.flush();
    await tick(3000);
    expect(sent).toHaveLength(1);
    finish[0]({ ok: true, revision: 4 });
    await tick(0);
    finish[1]({ ok: true, revision: 5 });
    await left;
    expect(sent.map((s) => [s.body, s.base])).toEqual([["a", 3], ["ab", 4]]);
  });
  it("won't save an emptied note over its text", async () => {
    const { saver, sent } = setup();
    type(saver, { title: "", body: " " });
    await tick(10000);
    expect(sent).toHaveLength(0);
  });
});

describe("when saving fails", () => {
  it("keeps the text on the device and tries again", async () => {
    const { saver, sent, store, answer } = setup();
    answer(async () => { throw new Error("offline"); });
    type(saver, note("typed offline"));
    await tick();
    expect(saver.state).toEqual({ status: "error", message: "offline" });
    expect(store.draft).toMatchObject({ body: "typed offline", base: 3 });
    answer(async () => ({ ok: true, revision: 4 }));
    await tick(3000);
    expect(sent).toHaveLength(2);
    expect(saver.state.status).toBe("saved");
    expect(store.draft).toBeNull();
  });
  it("brings the text back on the next visit and saves it", async () => {
    const { saver, sent } = setup({ draft: { ...note("left over"), base: 3 } });
    expect(saver.start()).toEqual(note("left over"));
    await tick();
    expect(sent[0]).toMatchObject({ body: "left over", base: 3 });
  });
  it("checks old text against the revision it was typed over", async () => {
    const { saver, sent } = setup({ draft: { ...note("stale"), base: 1 } });
    saver.start();
    await tick();
    expect(sent[0].base).toBe(1);
  });
  it("forgets a draft that did reach the server", () => {
    const { saver, store } = setup({ draft: { ...note("one"), base: 2 } });
    expect(saver.start()).toBeNull();
    expect(store.draft).toBeNull();
  });
});

describe("when the note changed somewhere else", () => {
  const theirs = { ...note("theirs"), revision: 9 };
  async function conflicted() {
    const all = setup();
    all.answer(async () => ({ ok: false, conflict: theirs }));
    type(all.saver, note("mine"));
    await tick();
    return all;
  }
  it("stops and keeps both versions", async () => {
    const { saver, sent, store } = await conflicted();
    type(saver, note("mine, longer"));
    await tick(60000);
    expect(sent).toHaveLength(1);
    expect(saver.state).toEqual({ status: "conflict", theirs });
    expect(store.draft).toMatchObject({ body: "mine, longer", base: 3 });
  });
  it("keeping mine saves over theirs and asks for theirs to be kept", async () => {
    const { saver, sent, answer } = await conflicted();
    answer(async () => ({ ok: true, revision: 10 }));
    await saver.keepMine();
    expect(sent[1]).toEqual({ ...note("mine"), base: 9, keepCurrent: true });
    expect(saver.state.status).toBe("saved");
  });
  it("using theirs writes nothing", async () => {
    const { saver, sent, store } = await conflicted();
    expect(saver.useTheirs()).toEqual(note("theirs"));
    await saver.flush();
    expect(sent).toHaveLength(1);
    expect(store.draft).toBeNull();
  });
  it("isn't a conflict if both sides wrote the same", async () => {
    const { saver, answer } = setup();
    answer(async () => ({ ok: false, conflict: { ...note("same"), revision: 9 } }));
    type(saver, note("same"));
    await tick();
    expect(saver.state.status).toBe("saved");
  });
});

describe("fetching a newer copy", () => {
  it("shows it only when nothing is unsaved", () => {
    const { saver } = setup();
    expect(saver.receive({ ...note("old"), revision: 3 })).toBeNull();
    expect(saver.receive({ ...note("new"), revision: 4 })).toMatchObject({ body: "new" });
    type(saver, note("typing"));
    expect(saver.receive({ ...note("newer"), revision: 5 })).toBeNull();
  });
});

describe("new, restored and deleted notes", () => {
  it("creates a new note on its first text", async () => {
    const { saver, sent } = setup({ saved: null });
    type(saver, note("first", ""));
    await tick();
    expect(sent[0]).toMatchObject({ body: "first", base: null });
  });
  it("restoring keeps the replaced text", async () => {
    const { saver, sent } = setup();
    await saver.replace(note("older"));
    expect(sent).toEqual([{ ...note("older"), base: 3, keepCurrent: true }]);
  });
  it("saves what's left when the note closes, then stops", async () => {
    const { saver, sent } = setup();
    type(saver, note("last words"));
    await saver.stop();
    type(saver, note("ignored"));
    await tick(10000);
    expect(sent.map((s) => s.body)).toEqual(["last words"]);
  });
  it("stops saving once discarded", async () => {
    const { saver, sent, store } = setup();
    type(saver, note("x"));
    saver.discard();
    await tick(10000);
    await saver.flush();
    expect(sent).toHaveLength(0);
    expect(store.draft).toBeNull();
  });
});
