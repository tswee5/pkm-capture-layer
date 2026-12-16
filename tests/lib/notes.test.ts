import { describe, expect, it } from "vitest";
import { createNote, NoteConflict, updateNote } from "../../lib/notes";
import { fakeSupabase } from "../helpers";

const ID = "11111111-1111-4111-8111-111111111111";
const setup = (extra: object = {}) => {
  const db = fakeSupabase({
    articles: [{ id: ID, user_id: "me", source: "note", headline: "T", personal_notes: "one", note_revision: 4, created_at: "2026-12-01", deleted_at: null, article_topics: [], ...extra }],
    note_versions: [], user_integrations: [],
  });
  return { db, row: () => db.tables.articles[0], versions: () => db.tables.note_versions };
};

describe("updateNote", () => {
  it("saves text based on the stored revision", async () => {
    const { db, row } = setup();
    await updateNote(db, "me", ID, { title: "T", body: "two", base_revision: 4 });
    expect(row().personal_notes).toBe("two");
  });
  it("refuses to save over a newer revision, and says what's there", async () => {
    const { db, row } = setup();
    const err = await updateNote(db, "me", ID, { body: "two", base_revision: 3 }).catch((e) => e);
    expect(err).toBeInstanceOf(NoteConflict);
    expect(err.current).toMatchObject({ personal_notes: "one", note_revision: 4 });
    expect(row().personal_notes).toBe("one");
  });
  it("isn't a conflict when the text is already the same", async () => {
    const { db, row } = setup();
    await updateNote(db, "me", ID, { title: "T", body: "one", base_revision: 1 });
    expect(row().note_edited_at).toBeUndefined();
  });
  it("still works for clients that don't send a revision", async () => {
    const { db, row } = setup();
    await updateNote(db, "me", ID, { body: "from MCP" });
    expect(row()).toMatchObject({ headline: "T", personal_notes: "from MCP" });
  });
  it("puts the replaced text in the history when asked", async () => {
    const { db, versions } = setup();
    await updateNote(db, "me", ID, { body: "two", base_revision: 4, keep_current: true });
    expect(versions()).toMatchObject([{ article_id: ID, user_id: "me", title: "T", body: "one" }]);
  });
  it("won't touch another account's note", async () => {
    const { db } = setup({ user_id: "someone else" });
    await expect(updateNote(db, "me", ID, { body: "x" })).rejects.toThrow("Note not found");
  });
});

describe("createNote", () => {
  it("doesn't make a second note when a save is retried", async () => {
    const { db, row } = setup({ note_revision: 0 });
    await createNote(db, "me", { id: ID, title: "T", body: "one, and more" });
    expect(db.tables.articles).toHaveLength(1);
    expect(row().personal_notes).toBe("one, and more");
  });
});
