import { getSchema, type JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { parseNote, renderBlock, serializeNote, settle, type ParsedNote } from "../../lib/editor/noteDoc";
import { noteSchemaExtensions } from "../../lib/editor/schema";

const schema = getSchema(noteSchemaExtensions);

// What the editor does: load the document, then report it back.
function open(markdown: string): ParsedNote {
  const parsed = parseNote(markdown);
  const loaded = schema.nodeFromJSON(parsed.doc);
  loaded.check();
  return settle(parsed, loaded.toJSON());
}
const roundTrip = (markdown: string) => {
  const note = open(markdown);
  return serializeNote(note.doc, note);
};
const edit = (markdown: string, change: (nodes: JSONContent[]) => void) => {
  const note = open(markdown);
  const doc = structuredClone(note.doc);
  change(doc.content!);
  return serializeNote(doc, note);
};
const paragraph = (text: string): JSONContent => ({ type: "paragraph", content: [{ type: "text", text }] });

const MESSY = [
  "\n# 1.1 What is AI",
  "* star bullets\n* kept as stars  \n   * odd indent",
  "Two  spaces, a & b, x < y, snake_case, [[1.2 Other note]] and [[A|label]]",
  "\n\n1) paren list\n2) second",
  "- [ ] todo\n- [x] done",
  "- loose\n\n- list",
  "```js\nconst a = `x`; // **not bold**\n```",
  "![image](https://example.com/a.png) with text[^1]",
  "[^1]: A footnote",
  "<details>\n<summary>HTML</summary>\n</details>",
  "| a | b |\n|:--|--:|\n| 1 | 2 |",
  "Setext\n===",
  "> quote\n> more",
  "***",
  "line one\nline two  \nline three\\\nfour",
  "<https://example.com> https://example.com/a_b [ref][r]",
  "[r]: https://example.com\n",
].join("\n\n");

describe("opening and saving without editing", () => {
  it("gives back every character", () => {
    expect(roundTrip(MESSY)).toBe(MESSY);
    for (const block of MESSY.split("\n\n")) expect(roundTrip(block)).toBe(block);
    expect(roundTrip("")).toBe("");
    expect(roundTrip("a\n\n\n\nb\n\n")).toBe("a\n\n\n\nb\n\n");
  });
});

describe("editing one block", () => {
  it("leaves every other block exactly as it was", () => {
    const out = edit(MESSY, (nodes) => {
      const at = nodes.findIndex((n) => JSON.stringify(n).includes("snake_case"));
      nodes[at] = paragraph("Changed");
    });
    expect(out).toBe(MESSY.replace(/Two {2}spaces.*label\]\]/, "Changed"));
  });
  it("handles added, removed and moved blocks", () => {
    expect(edit("a\n\n\nb\n\nc", (n) => n.splice(1, 1))).toBe("a\n\nc");
    expect(edit("a\n\n\nb\n\nc", (n) => n.push(paragraph("d")))).toBe("a\n\n\nb\n\nc\n\nd");
    expect(edit("a\n\nb", (n) => n.reverse())).toBe("b\n\na");
    expect(edit("a", (n) => n.splice(0, 1, { type: "paragraph" }))).toBe("");
  });
});

describe("renderBlock", () => {
  it("writes ordinary text without needless escapes", () => {
    for (const text of ["[[Other note]]", "a & b < c", "snake_case_name", "2 * 3 = 6", "~5 items", "C# and F#", "see [1]"]) {
      expect(renderBlock(paragraph(text))).toBe(text);
    }
  });
  it("escapes text that would turn into formatting", () => {
    for (const text of ["# not a heading", "1. not a list", "- not a list", "**not bold**", "> not a quote", "&amp; literal", "<b>literal</b>", "`not code`"]) {
      const written = renderBlock(paragraph(text));
      expect(written).not.toBe(text);
      expect(open(written).doc.content).toEqual([schema.nodeFromJSON(paragraph(text)).toJSON()]);
    }
  });
  it("keeps bare links bare", () => {
    const url = "https://example.com/a_b";
    const link = { type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] };
    expect(renderBlock({ type: "paragraph", content: [{ type: "text", text: "See " }, link] })).toBe(`See ${url}`);
  });
});

describe("Markdown the editor can't show", () => {
  it("is kept as written instead of being dropped", () => {
    const kinds = open(MESSY).doc.content!.filter((n) => n.type === "verbatim").map((n) => n.content![0].text);
    expect(kinds).toContain("![image](https://example.com/a.png) with text[^1]");
    expect(kinds.join("\n")).toContain("<details>");
    expect(kinds).not.toContain("> quote\n> more");
  });
});
