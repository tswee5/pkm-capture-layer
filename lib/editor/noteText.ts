// What the note page shows for a stored note. A note has one title. Many notes
// also begin with a "# Heading" repeating it, so that heading is hidden, and
// leaves the stored text with the first real edit (the note's history keeps it).

import { deriveNoteTitle, explicitNoteTitle } from "../noteTitle";
import type { NoteText } from "./noteSaver";

const FIRST_HEADING = /^\s*# +[^\n]*(?:\n+|$)/;
// "2.3 Multimodal models" and "Multimodal models" are the same title.
const bare = (title: string) => title.replace(/^[\d.]+\s+/, "").trim().toLowerCase();

export function shownText(note: { headline: string; personal_notes: string | null }): NoteText {
  const body = note.personal_notes ?? "";
  const heading = body.match(FIRST_HEADING)?.[0];
  if (heading && bare(deriveNoteTitle(heading)) === bare(note.headline)) {
    return { title: note.headline, body: body.slice(heading.length) };
  }
  return { title: explicitNoteTitle(note), body };
}
