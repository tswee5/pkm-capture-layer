import { describe, expect, it } from "vitest";
import { excerptOf, filterChips, filterItems, groupInbox, inInbox, NO_FILTERS, noteByTitle, parseFilters } from "../../lib/library";
import type { Article, Topic } from "../../types";

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).toISOString();
const item = (id: string, patch: Partial<Article> = {}) =>
  ({
    id, source: "manual", headline: id, domain: "example.com", origin: null, personal_notes: null, og_description: null,
    depth_flag: null, read_at: null, last_captured_at: at(12, 10), created_at: at(12, 10), topics: [], ...patch,
  }) as Article;
const tag = (id: string, parent_id: string | null = null) => ({ id, name: id, parent_id }) as Topic;
const ids = (items: Article[]) => items.map((i) => i.id);

describe("parseFilters", () => {
  it("reads valid values and ignores anything else", () => {
    expect(parseFilters(new URLSearchParams("kind=note&month=2026-12&source=substack&tag=t1"))).toEqual({
      ...NO_FILTERS, kind: "note", month: "2026-12", source: "substack", tag: "t1",
    });
    expect(parseFilters(new URLSearchParams("kind=bogus&read=maybe&depth=x&month=December&source=toString"))).toEqual(NO_FILTERS);
  });
});

describe("filterItems", () => {
  const tags = [tag("ai"), tag("models", "ai"), tag("art")];
  const all = [
    item("deep-read", { depth_flag: "deep", read_at: at(12, 11), topics: [tags[1]] }),
    item("surface", { depth_flag: "surface", last_captured_at: at(11, 30, 23) }),
    item("unsorted", { origin: "substack", topics: [tags[2]] }),
    item("tweet", { source: "twitter" }),
    item("note", { source: "note", topics: [tags[0]] }),
  ];
  const run = (patch: object) => ids(filterItems(all, { ...NO_FILTERS, ...patch }, tags));

  it("shows everything without filters, notes included", () => {
    expect(run({})).toEqual(ids(all));
  });
  it("filters by type, status, depth, source and month", () => {
    expect(run({ kind: "note" })).toEqual(["note"]);
    expect(run({ kind: "article" })).not.toContain("note");
    expect(run({ read: "read" })).toEqual(["deep-read"]);
    expect(run({ depth: "none" })).toEqual(["unsorted", "tweet"]);
    expect(run({ source: "substack" })).toEqual(["unsorted"]);
    expect(run({ month: "2026-11" })).toEqual(["surface"]); // local time, not UTC
  });
  it("includes nested tags and combines filters", () => {
    expect(run({ tag: "ai" })).toEqual(["deep-read", "note"]);
    expect(run({ tag: "ai", read: "read" })).toEqual(["deep-read"]);
    expect(run({ tag: "art", depth: "deep" })).toEqual([]);
  });
  it("gives each active filter one chip", () => {
    expect(filterChips({ ...NO_FILTERS, depth: "none", tag: "art", month: "2026-12" }, tags)).toEqual([
      { key: "depth", label: "Not sorted" }, { key: "tag", label: "art" }, { key: "month", label: "December 2026" },
    ]);
  });
});

describe("Inbox", () => {
  it("holds links and bookmarks with no depth, never notes", () => {
    expect(inInbox(item("a"))).toBe(true);
    expect(inInbox(item("a", { source: "twitter" }))).toBe(true);
    expect(inInbox(item("a", { depth_flag: "deep" }))).toBe(false);
    expect(inInbox(item("a", { source: "note" }))).toBe(false);
  });
  it("groups by day, then by source in order of each source's newest item", () => {
    const days = groupInbox(
      [
        item("x1", { source: "twitter", last_captured_at: at(12, 10, 15) }),
        item("s1", { origin: "substack", last_captured_at: at(12, 10, 14) }),
        item("x2", { source: "twitter", last_captured_at: at(12, 10, 13) }),
        item("w1", { last_captured_at: at(12, 9) }),
      ],
      new Date(2026, 11, 10, 18),
    );
    expect(days.map((d) => [d.label, d.sources.map((s) => [s.source, ids(s.items)])])).toEqual([
      ["Today", [["x", ["x1", "x2"]], ["substack", ["s1"]]]],
      ["Yesterday", [["web", ["w1"]]]],
    ]);
  });
});

describe("excerptOf", () => {
  it("prefers my note, then the page description", () => {
    expect(excerptOf(item("a", { personal_notes: "mine", og_description: "theirs" }))).toEqual({ text: "mine", mine: true });
    expect(excerptOf(item("a", { og_description: "Tom &amp; Jerry" }))).toEqual({ text: "Tom & Jerry", mine: false });
    expect(excerptOf(item("a"))).toBeNull();
  });
  it("drops Markdown syntax and a heading that repeats the title", () => {
    const note = item("n", { source: "note", headline: "1.1 AI", personal_notes: "# 1.1 AI\n\n- **Bold** and [[Other note]]\n- [ ] task" });
    expect(excerptOf(note)?.text).toBe("Bold and Other note task");
  });
});

describe("noteByTitle", () => {
  it("ignores case, skips links, and prefers the oldest", () => {
    const items = [
      item("new", { source: "note", headline: "Evals", created_at: at(12, 9) }),
      item("old", { source: "note", headline: "evals", created_at: at(12, 1) }),
      item("link", { headline: "Evals", created_at: at(1, 1) }),
    ];
    expect(noteByTitle(items, " EVALS ")?.id).toBe("old");
    expect(noteByTitle(items, "nope")).toBeNull();
  });
});
