import { describe, expect, it } from "vitest";
import { detectOrigin, sourceLine, sourceOf } from "../../lib/itemSource";

const link = (domain: string | null, origin: string | null = null) => ({ source: "manual" as const, domain, origin });

describe("sourceOf", () => {
  it("separates X, notes, Substack and ordinary sites", () => {
    expect(sourceOf({ source: "twitter", domain: "x.com", origin: null })).toBe("x");
    expect(sourceOf({ source: "note", domain: null, origin: null })).toBe("note");
    expect(sourceOf(link("thezvi.substack.com"))).toBe("substack");
    expect(sourceOf(link("noahpinion.blog", "substack"))).toBe("substack");
    expect(sourceOf(link("kk.org"))).toBe("web");
    expect(sourceOf(link("notsubstack.com"))).toBe("web");
    expect(sourceOf(link(null))).toBe("web");
  });
});

describe("sourceLine", () => {
  it("names the site or the author", () => {
    expect(sourceLine({ ...link("noahpinion.blog", "substack"), tweet_author_handle: null })).toBe("noahpinion.blog");
    expect(sourceLine({ source: "twitter", domain: "x.com", origin: null, tweet_author_handle: "patio11" })).toBe("X · @patio11");
    expect(sourceLine({ ...link(null), tweet_author_handle: null })).toBe("Web");
  });
});

describe("detectOrigin", () => {
  it("recognises Substack by address, page or import tag", () => {
    expect(detectOrigin({ domain: "a.substack.com" })).toBe("substack");
    expect(detectOrigin({ domain: "noahpinion.blog", fromSubstack: true })).toBe("substack");
    expect(detectOrigin({ domain: "noahpinion.blog", tagNames: ["AI", "substack "] })).toBe("substack");
    expect(detectOrigin({ domain: "kk.org", tagNames: ["AI"] })).toBeNull();
  });
});
