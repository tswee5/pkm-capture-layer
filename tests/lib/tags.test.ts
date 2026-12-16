import { describe, expect, it } from "vitest";
import { isSourceTag, recentTags, searchTags, tagLabel } from "../../lib/tags";
import type { Article } from "../../types";

const tag = (id: string, name: string, parent_id: string | null = null) => ({ id, name, parent_id });
const all = [tag("ai", "AI"), tag("models", "AI - Models", "ai"), tag("loose", "AI - Loose"), tag("art", "Art"), tag("maps", "Maps")];

describe("tagLabel", () => {
  it("drops the parent's prefix only when nested under it", () => {
    expect(tagLabel(all[1], all)).toBe("Models");
    expect(tagLabel(all[2], all)).toBe("AI - Loose");
    expect(tagLabel(all[0], all)).toBe("AI");
    expect(tagLabel(tag("x", "Renamed", "ai"), all)).toBe("Renamed");
  });
});

describe("searchTags", () => {
  const ids = (q: string) => searchTags(all, q).matches.map((t) => t.id);
  it("ranks exact, then prefix, then contains, and still matches the stored name", () => {
    expect(ids("ai")).toEqual(["ai", "loose", "models"]);
    expect(ids("ma")).toEqual(["maps"]);
    expect(ids("zzz")).toEqual([]);
  });
  it("finds an exact match by short or full name", () => {
    expect(searchTags(all, "models").exact?.id).toBe("models");
    expect(searchTags(all, " ai - MODELS ").exact?.id).toBe("models");
    expect(searchTags(all, "mod").exact).toBeNull();
  });
});

describe("recentTags", () => {
  const items = [{ topics: [all[3]] }, { topics: [all[0], all[3]] }] as unknown as Article[];
  it("puts tags used here first, then those on the newest items, skipping deleted ones", () => {
    expect(recentTags(all, ["gone", "maps"], items).map((t) => t.id)).toEqual(["maps", "art", "ai"]);
    expect(recentTags(all, ["maps", "models"], items, 1).map((t) => t.id)).toEqual(["maps"]);
  });
});

it("treats only Substack as a source", () => {
  expect(isSourceTag({ name: " substack" })).toBe(true);
  expect(isSourceTag({ name: "Substack strategy" })).toBe(false);
});
