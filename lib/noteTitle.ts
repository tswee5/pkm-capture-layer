// Note title rules. Separate from notes.ts so client components can use them
// without bundling the capture/sync code.

export const MAX_TITLE_LENGTH = 80;

// Title for a note saved without one: its first non-empty line, minus
// Markdown syntax.
export function deriveNoteTitle(body: string): string {
  for (const line of body.split("\n")) {
    const text = line
      .replace(/^\s*(?:>\s*|#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|\[[ xX]\]\s+)+/, "")
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\*\*|__|~~|`/g, "")
      .replace(/(^|\s)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, "$1$2")
      .trim();
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    return text.length > MAX_TITLE_LENGTH ? `${text.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…` : text;
  }
  return "Untitled note";
}

// The title the user actually typed, or "" if it was derived from the body.
export function explicitNoteTitle(note: { headline: string; personal_notes: string | null }): string {
  return note.headline === deriveNoteTitle(note.personal_notes ?? "") ? "" : note.headline;
}
