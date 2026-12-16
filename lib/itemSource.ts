// Where an item came from, kept separate from topic tags. Pure: used by the
// UI, capture.ts and tests.

import type { Article } from "../types";

export type SourceKey = "x" | "substack" | "web" | "note";

export const SOURCE_LABELS: Record<SourceKey, string> = {
  x: "X",
  substack: "Substack",
  web: "Web",
  note: "Notes",
};

type SourceFields = Pick<Article, "source" | "origin" | "domain">;

const isSubstackDomain = (domain: string | null) =>
  domain === "substack.com" || !!domain?.endsWith(".substack.com");

export function sourceOf(item: SourceFields): SourceKey {
  if (item.source === "twitter") return "x";
  if (item.source === "note") return "note";
  if (item.origin === "substack" || isSubstackDomain(item.domain)) return "substack";
  return "web";
}

// The small line above a title: the site for links, the author for X.
export function sourceLine(item: SourceFields & Pick<Article, "tweet_author_handle">): string {
  const source = sourceOf(item);
  if (source === "x") return item.tweet_author_handle ? `X · @${item.tweet_author_handle}` : "X";
  if (source === "note") return "Note";
  return item.domain ?? SOURCE_LABELS[source];
}

// What to store in articles.origin when a link is captured. Substack sites on
// custom domains are only recognisable from the page itself, or from the
// "Substack" tag that imports put on their items.
export function detectOrigin(input: { domain: string | null; fromSubstack?: boolean; tagNames?: string[] }): string | null {
  const tagged = input.tagNames?.some((name) => name.trim().toLowerCase() === "substack");
  return input.fromSubstack || tagged || isSubstackDomain(input.domain) ? "substack" : null;
}
