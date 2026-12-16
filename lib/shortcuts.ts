// Single-key shortcuts. Pure, so "never while typing" can be tested.

export interface KeyInfo {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target: { tagName?: string; isContentEditable?: boolean } | null;
}

const ACTIONS = new Map<string, ShortcutAction>(Object.entries({
  j: "next", ArrowDown: "next",
  k: "previous", ArrowUp: "previous",
  d: "deep", s: "surface", p: "purge", u: "undo", o: "original",
} as const));

export type ShortcutAction = "next" | "previous" | "deep" | "surface" | "purge" | "undo" | "original";

// The action for a key press, or null when it belongs to something else: a
// field being typed in, an open menu or dialog, or a browser shortcut.
export function shortcutFor(e: KeyInfo, overlayOpen: boolean): ShortcutAction | null {
  if (overlayOpen || e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return null;
  if (e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? "")) return null;
  return ACTIONS.get(e.key.length === 1 ? e.key.toLowerCase() : e.key) ?? null;
}

// The item to open next after `id` leaves the list: the one below, else above.
export function neighbour(ids: string[], id: string): string | null {
  const i = ids.indexOf(id);
  return i < 0 ? null : (ids[i + 1] ?? ids[i - 1] ?? null);
}
