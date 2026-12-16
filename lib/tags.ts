// How tags are shown. Stored names never change.

import type { Article, Topic } from "../types";

type TagLike = Pick<Topic, "id" | "name" | "parent_id">;

// "AI - Models" reads "Models" when it sits under "AI".
export function tagLabel(tag: TagLike, all: TagLike[]): string {
  const parent = all.find((t) => t.id === tag.parent_id);
  const prefix = parent ? `${parent.name} - `.toLowerCase() : "";
  return prefix && tag.name.toLowerCase().startsWith(prefix) ? tag.name.slice(prefix.length) : tag.name;
}

export const tagParentName = (tag: TagLike, all: TagLike[]): string | null =>
  all.find((t) => t.id === tag.parent_id)?.name ?? null;

// "Substack" says where something came from, not what it's about, so the app
// shows it as a source. The tag itself stays stored.
export const isSourceTag = (tag: Pick<Topic, "name">) => tag.name.trim().toLowerCase() === "substack";

// Tags to offer first: the ones used on this device, then those on the newest items.
export function recentTags<T extends TagLike>(all: T[], usedIds: string[], items: Article[], limit = 5): T[] {
  const ids = new Set(usedIds);
  for (const item of items) {
    if (ids.size >= limit * 3) break; // a few spare, in case some were deleted
    for (const topic of item.topics ?? []) ids.add(topic.id);
  }
  return [...ids].flatMap((id) => all.find((t) => t.id === id) ?? []).slice(0, limit);
}

// Matches on the full stored name, so "AI" still finds "Models".
export function searchTags<T extends TagLike>(all: T[], query: string): { matches: T[]; exact: T | null } {
  const wanted = query.trim().toLowerCase();
  const rank = (t: T) => {
    const label = tagLabel(t, all).toLowerCase();
    if (label === wanted || t.name.toLowerCase() === wanted) return 0;
    if (label.startsWith(wanted)) return 1;
    if (label.includes(wanted)) return 2;
    return t.name.toLowerCase().includes(wanted) ? 3 : 4;
  };
  const ranked = all.map((tag) => ({ tag, rank: rank(tag) })).filter((r) => r.rank < 4).sort((a, b) => a.rank - b.rank);
  return { matches: ranked.map((r) => r.tag), exact: ranked[0]?.rank === 0 ? ranked[0].tag : null };
}

