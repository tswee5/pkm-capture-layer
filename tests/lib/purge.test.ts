import { describe, expect, it } from "vitest";
import { captureItem } from "../../lib/capture";
import { updateNote } from "../../lib/notes";
import { deleteForever, purgeItem, restoreItem } from "../../lib/purge";
import { fakeSupabase } from "../helpers";

const setup = (patch = {}) =>
  fakeSupabase({
    articles: [
      {
        id: "a", user_id: "me", source: "manual", headline: "Page", canonical_url: "https://example.com/post",
        personal_notes: "my note", depth_flag: "deep", deleted_at: null, ...patch,
      },
    ],
  });

describe("purge", () => {
  it("hides an item without changing it, and restoring brings it back as it was", async () => {
    const db = setup();
    await purgeItem(db, "me", "a");
    expect(db.tables.articles[0]).toMatchObject({ personal_notes: "my note", depth_flag: "deep", deleted_at: expect.any(String) });
    await restoreItem(db, "me", "a");
    expect(db.tables.articles[0]).toMatchObject({ personal_notes: "my note", depth_flag: "deep", deleted_at: null });
  });

  it("only deletes for good what was purged first", async () => {
    const db = setup();
    await expect(deleteForever(db, "me", "a")).rejects.toThrow("Only purged");
    expect(db.tables.articles).toHaveLength(1);
    await purgeItem(db, "me", "a");
    await deleteForever(db, "me", "a");
    expect(db.tables.articles).toHaveLength(0);
  });

  it("never touches another account's items", async () => {
    const db = setup();
    await expect(purgeItem(db, "someone-else", "a")).rejects.toThrow("no longer exists");
    expect(db.tables.articles[0].deleted_at).toBeNull();
  });

  it("saving a purged link again restores it, keeping its note and depth", async () => {
    const db = setup({ deleted_at: "2026-12-01T00:00:00Z" });
    const result = await captureItem(db, "me", { url: "https://www.example.com/post?utm_source=x" });
    expect(result).toMatchObject({ merged: true, restored: true });
    expect(db.tables.articles).toHaveLength(1);
    expect(db.tables.articles[0]).toMatchObject({ deleted_at: null, personal_notes: "my note", depth_flag: "deep" });
  });

  it("a purged note can't be edited", async () => {
    const db = setup({ source: "note", deleted_at: "2026-12-01T00:00:00Z" });
    await expect(updateNote(db, "me", "a", { body: "new" })).rejects.toThrow("Note not found");
  });
});
