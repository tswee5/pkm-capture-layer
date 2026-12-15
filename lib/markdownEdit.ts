// Toolbar and Enter-key behavior for the note editor, as pure functions: given
// the text and selection, return one replacement plus the new selection.

export type MarkdownAction =
  | "heading" | "bold" | "italic" | "bullets" | "numbers" | "checklist" | "quote" | "link";

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
  selectionStart: number;
  selectionEnd: number;
}

const LINE_PREFIX: Partial<Record<MarkdownAction, (i: number) => string>> = {
  heading: () => "## ",
  bullets: () => "- ",
  numbers: (i) => `${i + 1}. `,
  checklist: () => "- [ ] ",
  quote: () => "> ",
};

const ANY_PREFIX = /^(?:#{1,6} |- \[[ xX]\] |[-*+] |\d+\. |> )/;

const HAS_PREFIX: Partial<Record<MarkdownAction, RegExp>> = {
  heading: /^#{1,6} /,
  bullets: /^[-*+] (?!\[[ xX]\] )/,
  numbers: /^\d+\. /,
  checklist: /^- \[[ xX]\] /,
  quote: /^> /,
};

export function applyMarkdown(text: string, start: number, end: number, action: MarkdownAction): TextEdit {
  const selected = text.slice(start, end);

  if (action === "bold" || action === "italic") {
    const mark = action === "bold" ? "**" : "_";
    const wrapped = text.slice(start - mark.length, start) === mark && text.slice(end, end + mark.length) === mark;
    if (wrapped) {
      const from = start - mark.length;
      return { from, to: end + mark.length, insert: selected, selectionStart: from, selectionEnd: from + selected.length };
    }
    return {
      from: start,
      to: end,
      insert: `${mark}${selected}${mark}`,
      selectionStart: start + mark.length,
      selectionEnd: end + mark.length,
    };
  }

  if (action === "link") {
    const isUrl = /^https?:\/\/\S+$/.test(selected);
    const label = isUrl ? "" : selected;
    const url = isUrl ? selected : "https://";
    const insert = `[${label}](${url})`;
    // Land on whichever half is still missing.
    const selectLabel = !label;
    const urlStart = start + label.length + 3;
    return {
      from: start,
      to: end,
      insert,
      selectionStart: selectLabel ? start + 1 : urlStart,
      selectionEnd: selectLabel ? start + 1 : urlStart + url.length,
    };
  }

  const from = text.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = text.indexOf("\n", end);
  const to = nextBreak === -1 ? text.length : nextBreak;
  const lines = text.slice(from, to).split("\n");
  const has = HAS_PREFIX[action]!;
  const remove = lines.every((line) => has.test(line));
  const insert = lines
    .map((line, i) => (remove ? line.replace(has, "") : LINE_PREFIX[action]!(i) + line.replace(ANY_PREFIX, "")))
    .join("\n");
  const caret = from + insert.length;
  return { from, to, insert, selectionStart: start === end ? caret : from, selectionEnd: caret };
}

// Enter inside a list continues it; Enter on an empty item ends it. Null means
// "let the browser handle it".
export function continueList(text: string, caret: number): TextEdit | null {
  const from = text.lastIndexOf("\n", caret - 1) + 1;
  const match = /^(\s*)(- \[[ xX]\] |[-*+] |(\d+)\. |> )/.exec(text.slice(from, caret));
  if (!match) return null;
  const nextBreak = text.indexOf("\n", caret);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;
  if (!text.slice(from + match[0].length, lineEnd).trim()) {
    return { from, to: lineEnd, insert: "", selectionStart: from, selectionEnd: from };
  }
  const marker = match[3] ? `${Number(match[3]) + 1}. ` : match[2].replace(/\[[xX]\]/, "[ ]");
  const insert = `\n${match[1]}${marker}`;
  return { from: caret, to: caret, insert, selectionStart: caret + insert.length, selectionEnd: caret + insert.length };
}
