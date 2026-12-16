// Formatting commands shared by the "/" menu, the selection toolbar and the
// phone toolbar.

import type { Editor } from "@tiptap/core";

export interface EditorCommand {
  id: string;
  label: string;
  icon: string; // short text drawn on toolbar buttons
  keywords?: string;
  inMenu?: boolean; // listed in the "/" menu
  run: (editor: Editor) => void;
  active?: (editor: Editor) => boolean;
  can?: (editor: Editor) => boolean;
}

export function editLink(editor: Editor) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const answer = window.prompt("Link address (leave empty to remove the link)", current || "https://");
  if (answer === null) return;
  const typed = answer.trim();
  const chain = editor.chain().focus().extendMarkRange("link");
  if (!typed || typed === "https://") {
    chain.unsetLink().run();
    return;
  }
  const href = /^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  if (editor.state.selection.empty && !current) {
    chain.insertContent({ type: "text", text: typed, marks: [{ type: "link", attrs: { href } }] }).run();
  } else {
    chain.setLink({ href }).run();
  }
}

export const COMMANDS: EditorCommand[] = [
  { id: "text", label: "Text", icon: "T", keywords: "paragraph plain", inMenu: true,
    run: (e) => e.chain().focus().clearNodes().run() },
  { id: "heading", label: "Heading", icon: "H", keywords: "h2 title section", inMenu: true,
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { id: "subheading", label: "Small heading", icon: "h", keywords: "h3 subheading", inMenu: true,
    run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive("heading", { level: 3 }) },
  { id: "bold", label: "Bold", icon: "B",
    run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { id: "italic", label: "Italic", icon: "I",
    run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { id: "strike", label: "Strikethrough", icon: "S",
    run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
  { id: "code", label: "Code", icon: "<>",
    run: (e) => e.chain().focus().toggleCode().run(), active: (e) => e.isActive("code") },
  { id: "link", label: "Link", icon: "Link", run: editLink, active: (e) => e.isActive("link") },
  { id: "bullets", label: "Bulleted list", icon: "•", keywords: "ul unordered points", inMenu: true,
    run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { id: "numbers", label: "Numbered list", icon: "1.", keywords: "ol ordered", inMenu: true,
    run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { id: "todo", label: "To-do list", icon: "☐", keywords: "task checkbox check", inMenu: true,
    run: (e) => e.chain().focus().toggleTaskList().run(), active: (e) => e.isActive("taskList") },
  { id: "outdent", label: "Move list item out", icon: "⇤",
    run: (e) => void (e.chain().focus().liftListItem("listItem").run() || e.chain().focus().liftListItem("taskItem").run()),
    can: (e) => e.can().liftListItem("listItem") || e.can().liftListItem("taskItem") },
  { id: "indent", label: "Move list item in", icon: "⇥",
    run: (e) => void (e.chain().focus().sinkListItem("listItem").run() || e.chain().focus().sinkListItem("taskItem").run()),
    can: (e) => e.can().sinkListItem("listItem") || e.can().sinkListItem("taskItem") },
  { id: "quote", label: "Quote", icon: "“", keywords: "blockquote", inMenu: true,
    run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
  { id: "codeblock", label: "Code block", icon: "{}", keywords: "pre monospace", inMenu: true,
    run: (e) => e.chain().focus().toggleCodeBlock().run(), active: (e) => e.isActive("codeBlock") },
  { id: "table", label: "Table", icon: "▦", keywords: "grid columns rows", inMenu: true,
    run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run() },
  { id: "divider", label: "Divider", icon: "—", keywords: "line rule hr", inMenu: true,
    run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: "undo", label: "Undo", icon: "↶", run: (e) => e.chain().focus().undo().run(), can: (e) => e.can().undo() },
  { id: "redo", label: "Redo", icon: "↷", run: (e) => e.chain().focus().redo().run(), can: (e) => e.can().redo() },
];

const pick = (...ids: string[]) => ids.map((id) => COMMANDS.find((c) => c.id === id)!);
export const SELECTION_TOOLS = pick("bold", "italic", "strike", "code", "link", "heading", "subheading", "bullets", "quote");
export const PHONE_TOOLS = pick("undo", "redo", "heading", "bold", "italic", "bullets", "numbers", "todo", "outdent", "indent", "link", "quote", "code", "strike");
