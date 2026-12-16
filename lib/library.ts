// Which items each screen shows, and the Library's filters. Filters live in
// the URL, so Back, reload and bookmarks keep them. Pure and tested.

import type { Article, DepthFlag, Topic } from "../types";
import { tagLabel } from "./tags";
import { groupByDay, localDayKey, type DayGroup } from "./feedDates";
import { withDescendants } from "./folderTree";
import { decodeHtmlEntities } from "./htmlEntities";
import { SOURCE_LABELS, sourceOf, type SourceKey } from "./itemSource";

export interface LibraryFilters {
  kind: "article" | "note" | null; // article = links and X bookmarks
  read: "unread" | "read" | null;
  depth: DepthFlag | "none" | null; // none = not sorted yet
  tag: string | null; // tag id; includes tags nested under it
  source: SourceKey | null;
  month: string | null; // YYYY-MM, local time
}

export type FilterKey = keyof LibraryFilters;

export const NO_FILTERS: LibraryFilters = { kind: null, read: null, depth: null, tag: null, source: null, month: null };

const ALLOWED: Partial<Record<FilterKey, readonly string[]>> = {
  kind: ["article", "note"],
  read: ["unread", "read"],
  depth: ["deep", "surface", "none"],
  source: Object.keys(SOURCE_LABELS),
};

export function parseFilters(params: { get(name: string): string | null }): LibraryFilters {
  const out: Record<string, string | null> = {};
  for (const key of Object.keys(NO_FILTERS) as FilterKey[]) {
    const value = params.get(key) || null;
    const valid = value && (ALLOWED[key]?.includes(value) ?? (key !== "month" || /^\d{4}-\d{2}$/.test(value)));
    out[key] = valid ? value : null;
  }
  return out as unknown as LibraryFilters;
}

export const monthOf = (item: Pick<Article, "last_captured_at">) =>
  localDayKey(new Date(item.last_captured_at)).slice(0, 7);

export const monthLabel = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
};

export function filterItems(items: Article[], filters: LibraryFilters, tags: Topic[]): Article[] {
  const tagIds = filters.tag ? withDescendants(tags, filters.tag) : null;
  return items.filter((item) => {
    const isNote = item.source === "note";
    if (filters.kind && (filters.kind === "note") !== isNote) return false;
    // Notes have no read state or depth, so those filters leave them out.
    if ((filters.read || filters.depth) && isNote) return false;
    if (filters.read && (filters.read === "read") !== !!item.read_at) return false;
    if (filters.depth && (item.depth_flag ?? "none") !== filters.depth) return false;
    if (filters.source && sourceOf(item) !== filters.source) return false;
    if (filters.month && monthOf(item) !== filters.month) return false;
    if (tagIds && !(item.topics ?? []).some((t) => tagIds.has(t.id))) return false;
    return true;
  });
}

const DEPTH_LABELS = { deep: "Deep Dive", surface: "Surface", none: "Not sorted" };

// One removable chip per active filter.
export function filterChips(filters: LibraryFilters, tags: Topic[]): { key: FilterKey; label: string }[] {
  const chips: { key: FilterKey; label: string }[] = [];
  if (filters.kind) chips.push({ key: "kind", label: filters.kind === "note" ? "Notes" : "Links" });
  if (filters.read) chips.push({ key: "read", label: filters.read === "read" ? "Read" : "Unread" });
  if (filters.depth) chips.push({ key: "depth", label: DEPTH_LABELS[filters.depth] });
  if (filters.tag) {
    const tag = tags.find((t) => t.id === filters.tag);
    chips.push({ key: "tag", label: tag ? tagLabel(tag, tags) : "Unknown tag" });
  }
  if (filters.source) chips.push({ key: "source", label: SOURCE_LABELS[filters.source] });
  if (filters.month) chips.push({ key: "month", label: monthLabel(filters.month) });
  return chips;
}

// Inbox = saved links and bookmarks with no depth chosen yet. Notes are
// documents, not something to triage.
export const inInbox = (item: Article) => item.source !== "note" && !item.depth_flag;

// A source with this many items on one day (an import, a bookmark sync) starts
// as a single row, so it can't bury everything else.
export const COLLAPSE_AT = 10;

export interface SourceGroup {
  source: SourceKey;
  items: Article[];
}

// Days newest first; inside a day, one group per source, ordered by each
// source's newest item.
export function groupInbox(items: Article[], now: Date = new Date()): (DayGroup<Article> & { sources: SourceGroup[] })[] {
  return groupByDay(items, (i) => i.last_captured_at, now).days.map((day) => {
    const groups = new Map<SourceKey, SourceGroup>();
    for (const item of day.items) {
      const source = sourceOf(item);
      const group = groups.get(source) ?? { source, items: [] };
      group.items.push(item);
      groups.set(source, group);
    }
    return { ...day, sources: [...groups.values()] };
  });
}

// Two lines under a title in a list: my own note if there is one, otherwise
// the page's description. Bookmarks' titles already are the tweet text.
export function excerptOf(item: Article): { text: string; mine: boolean } | null {
  const own = plainText(item.personal_notes ?? "", item.source === "note" ? item.headline : null);
  if (own) return { text: own, mine: true };
  if (item.source !== "manual" || !item.og_description) return null;
  return { text: decodeHtmlEntities(item.og_description), mine: false };
}

function plainText(markdown: string, title: string | null): string {
  const lines = markdown
    .slice(0, 1000)
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*(?:>\s*|#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|\[[ xX]\]\s+)+/, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\*\*|__|~~|`/g, "")
        .trim(),
    )
    .filter(Boolean);
  if (title && lines[0] === title) lines.shift();
  return lines.join(" ").slice(0, 300);
}

// Where a [[Title]] link points. Same rule as findNoteByTitle in notes.ts:
// case-insensitive, oldest wins.
export function noteByTitle(items: Article[], title: string): Article | null {
  const wanted = title.trim().toLowerCase();
  return (
    items
      .filter((a) => a.source === "note" && a.headline.toLowerCase() === wanted)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null
  );
}
