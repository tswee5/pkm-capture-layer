// Markdown <-> editor document, without losing anything.
//
// A note is split into top-level blocks, and each block remembers its exact
// source text. On save, a block that wasn't touched is written back byte for
// byte, so editing one line never reformats the rest. An edited block is
// rendered as plainly as possible, then read back to check it still means the
// same. Markdown the editor can't represent (images, footnotes, HTML...) becomes
// a "verbatim" block holding its source.

import type { JSONContent } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { Marked } from "marked";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { noteSchemaExtensions } from "./schema";

interface Block {
  source: string; // without the blank lines around it
  gap: string; // the blank lines after it
  nodes: string[]; // the editor nodes it became, as JSON
}

export interface ParsedNote {
  doc: JSONContent;
  lead: string;
  blocks: Block[];
}

// Escaping is switched per call: none first, then Tiptap's own.
let escape: (text: string) => string = (t) => t;

const makeManager = () => {
  const manager = new MarkdownManager({
    // Our own instance, so nothing else that uses "marked" is affected.
    marked: new Marked({ gfm: true, breaks: true }) as unknown as NonNullable<
      ConstructorParameters<typeof MarkdownManager>[0]
    >["marked"],
    extensions: noteSchemaExtensions,
  });
  const inner = manager as unknown as { escapeMarkdownSyntax: (t: string) => string; encodeTextForMarkdown: unknown; codeTypes: Set<string> };
  const strict = inner.escapeMarkdownSyntax.bind(manager);
  inner.encodeTextForMarkdown = (text: string, node: JSONContent, parent?: JSONContent) =>
    (parent?.type && inner.codeTypes.has(parent.type)) || node.marks?.some((m) => inner.codeTypes.has(m.type))
      ? text
      : escape(text);
  return { manager, strict };
};
const { manager, strict } = makeManager();

const escapeAll = (text: string) =>
  strict(text)
    .replace(/&(?=[a-z\d#]+;)/gi, "&amp;")
    .replace(/<(?=[a-z/!?])/gi, "&lt;")
    // Things that would start a heading, list or quote.
    .replace(/^(\s*)([#>+-])/gm, "$1\\$2")
    .replace(/^(\s*\d+)([.)])(?=\s|$)/gm, "$1\\$2");

function render(node: JSONContent, escaper: (t: string) => string): string {
  escape = escaper;
  try {
    return manager.serialize({ type: "doc", content: [node] }).replace(/^\n+|\s+$/g, "");
  } finally {
    escape = (t) => t;
  }
}

// Node JSON with everything that doesn't matter for meaning taken out:
// defaults, edge whitespace, and how text happens to be split up.
function essence(nodes: JSONContent[] | undefined): unknown {
  const out: { type?: string; text?: string; [key: string]: unknown }[] = [];
  for (const node of nodes ?? []) {
    const marks = (node.marks ?? [])
      .map((m) => (m.type === "link" ? `link:${m.attrs?.href}:${m.attrs?.title ?? ""}` : m.type))
      .sort()
      .join();
    const last = out.at(-1);
    if (node.type === "text" && last?.type === "text" && last.marks === marks) {
      last.text += node.text ?? "";
      continue;
    }
    const attrs = Object.entries(node.attrs ?? {}).filter(
      ([key, v]) => v !== null && v !== undefined && v !== false && !(key === "start" && v === 1) && !(/span$/.test(key) && v === 1),
    );
    out.push({
      type: node.type, marks, text: node.text,
      attrs: Object.fromEntries(attrs.sort(([a], [b]) => a.localeCompare(b))),
      content: node.content?.length ? essence(node.content) : undefined,
    });
  }
  if (out[0]?.type === "text") out[0].text = out[0].text!.trimStart();
  const end = out.at(-1);
  if (end?.type === "text") end.text = end.text!.trimEnd();
  return out;
}
const sameNodes = (a: JSONContent[], b: JSONContent[]) => JSON.stringify(essence(a)) === JSON.stringify(essence(b));

const parseNodes = (source: string): JSONContent[] =>
  (manager.parse(source).content ?? []).filter((n) => !isEmptyParagraph(n));

const isEmptyParagraph = (n: JSONContent) => n.type === "paragraph" && !n.content?.some((c) => c.type !== "text" || c.text?.trim());

// The meaning of Markdown according to an independent parser (the one that
// shows notes elsewhere in the app).
function meaning(markdown: string): string {
  const tree = fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clean = (node: any): unknown => {
    const { position: _position, spread: _spread, children, ...rest } = node;
    void _position;
    void _spread;
    if (typeof rest.value === "string" && node.type === "text") rest.value = rest.value.replace(/[ \t]*\n[ \t]*/g, "\n");
    if (!children) return rest;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const kids: any[] = [];
    for (const child of children) {
      // Line breaks in a note show either way, so both spellings are equal.
      const kid = child.type === "break" ? { type: "text", value: "\n" } : clean(child);
      const last = kids.at(-1);
      if (kid && last?.type === "text" && (kid as { type: string }).type === "text") last.value += (kid as { value: string }).value;
      else kids.push(kid);
    }
    return { ...rest, children: kids };
  };
  return JSON.stringify(clean(tree));
}

// One edited block as Markdown.
export function renderBlock(node: JSONContent): string {
  if (node.type === "verbatim") return (node.content ?? []).map((c) => c.text ?? "").join("");
  if (isEmptyParagraph(node)) return "";
  const tidy = (text: string) =>
    text
      .replace(/ {2}\n/g, "\n")
      .replace(/\[(https?:\/\/[^\]\s]+)\]\(\1\)/g, "$1");
  const plain = render(node, (t) => t);
  const escaped = render(node, escapeAll);
  const intended = meaning(escaped);
  // Plainest first. Both parsers have to agree that nothing changed.
  const safe = [tidy(plain), plain, tidy(escaped)].find(
    (candidate) => meaning(candidate) === intended && sameNodes(parseNodes(candidate), [node]),
  );
  return safe ?? escaped;
}

const verbatim = (source: string): JSONContent => ({ type: "verbatim", content: [{ type: "text", text: source }] });

// The editor nodes for one block, or a verbatim block if any meaning would be
// lost by editing it as rich text.
function blockNodes(source: string): JSONContent[] {
  try {
    const nodes = parseNodes(source);
    if (nodes.length > 0 && meaning(nodes.map(renderBlock).join("\n\n")) === meaning(source)) return nodes;
  } catch {
    // Fall through: keep the source.
  }
  return [verbatim(source)];
}

export function parseNote(markdown: string): ParsedNote {
  const text = markdown.replace(/\r\n?/g, "\n");
  const blocks: Block[] = [];
  const content: JSONContent[] = [];
  let lead = "";
  const tokens = manager.instance.lexer(text);
  // Every character must belong to a token. If not, keep the note whole.
  const pieces = tokens.map((t) => t.raw).join("") === text ? tokens.map((t) => ({ raw: t.raw, space: t.type === "space" })) : [{ raw: text, space: false }];
  for (const { raw, space } of pieces) {
    if (space || !raw.trim()) {
      if (blocks.length) blocks[blocks.length - 1].gap += raw;
      else lead += raw;
      continue;
    }
    const source = raw.replace(/\n+$/, "");
    const nodes = blockNodes(source);
    content.push(...nodes);
    blocks.push({ source, gap: raw.slice(source.length), nodes: nodes.map((n) => JSON.stringify(n)) });
  }
  return { doc: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }, lead, blocks };
}

// After the editor has loaded a document it fills in default attributes, so
// the blocks have to be re-keyed to what the editor will report back.
export function settle(parsed: ParsedNote, loaded: JSONContent): ParsedNote {
  const nodes = loaded.content ?? [];
  let at = 0;
  return {
    ...parsed,
    doc: loaded,
    blocks: parsed.blocks.map((block) => ({
      ...block,
      nodes: block.nodes.map(() => JSON.stringify(nodes[at++] ?? null)),
    })),
  };
}

export function serializeNote(doc: JSONContent, original: ParsedNote): string {
  const nodes = doc.content ?? [];
  const keys = nodes.map((n) => JSON.stringify(n));
  const out: { text: string; block: number }[] = [];
  let expected = 0; // look near the last match first, so repeated text keeps its own spacing
  for (let i = 0; i < nodes.length; ) {
    const matches = (b: Block) => b.nodes.every((key, j) => keys[i + j] === key);
    let found = original.blocks.findIndex((b, index) => index >= expected && matches(b));
    if (found < 0) found = original.blocks.findIndex(matches);
    if (found >= 0) {
      out.push({ text: original.blocks[found].source, block: found });
      i += original.blocks[found].nodes.length;
      expected = found + 1;
      continue;
    }
    const text = renderBlock(nodes[i]);
    if (text) out.push({ text, block: -1 });
    i += 1;
  }
  if (out.length === 0) return "";
  // A block edited in place keeps the blank lines of the one it replaced.
  out.forEach((piece, i) => {
    if (piece.block >= 0) return;
    const before = out[i - 1]?.block ?? -1;
    const after = out[i + 1]?.block ?? original.blocks.length;
    if ((i === 0 || before >= 0) && after === before + 2) piece.block = before + 1;
  });
  let result = out[0].block === 0 ? original.lead : "";
  out.forEach((piece, i) => {
    result += piece.text;
    const next = out[i + 1];
    const gap = original.blocks[piece.block]?.gap ?? "";
    if (next) result += gap && next.block === piece.block + 1 ? gap : "\n\n";
    else if (piece.block === original.blocks.length - 1) result += gap;
  });
  return result;
}

// For text pasted into the editor.
export const markdownToNodes = (markdown: string): JSONContent[] => parseNote(markdown).doc.content ?? [];
