// What the note editor can represent. Anything else in a note is kept, word
// for word, in a "kept as written" block (see noteDoc.ts).

import { Node } from "@tiptap/core";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";

const Doc = Node.create({
  name: "doc",
  topNode: true,
  content: "(block | verbatim)+",
  renderMarkdown: (node, h) => h.renderChildren(node.content ?? [], "\n\n"),
});

export const Verbatim = Node.create({
  name: "verbatim",
  group: "verbatim",
  content: "text*",
  marks: "",
  code: true,
  defining: true,
  isolating: true,
  parseHTML: () => [{ tag: "pre[data-verbatim]", preserveWhitespace: "full" }],
  renderHTML: () => ["pre", { "data-verbatim": "" }, 0],
});

export const noteSchemaExtensions = [
  StarterKit.configure({
    document: false,
    underline: false, // Markdown has no underline
    trailingNode: false,
    link: { openOnClick: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } },
  }),
  Doc,
  Verbatim,
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: false } }),
];
