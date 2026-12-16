// Editor behavior on top of the note format (lib/editor/schema.ts).

import { Extension, type Editor } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { markdownToNodes } from "@/lib/editor/noteDoc";
import { noteSchemaExtensions } from "@/lib/editor/schema";
import { WIKI_LINK_PREFIX } from "@/lib/wikiLinks";
import { COMMANDS, type EditorCommand } from "./commands";

const WIKI_LINK = /\[\[([^[\]\n]+)\]\]/g;

// [[Note title]] stays plain text in the document; this only styles it and
// makes it open the note.
function wikiLinks(openNote: (href: string, newTab: boolean) => void) {
  const decorate = (doc: Editor["state"]["doc"]) => {
    const found: Decoration[] = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return;
      if (node.type.spec.code) return false;
      const text = node.textBetween(0, node.content.size, undefined, "\n");
      for (const match of text.matchAll(WIKI_LINK)) {
        const title = match[1].split("|")[0].split("#")[0].trim();
        const from = pos + 1 + match.index;
        if (!title || doc.rangeHasMark(from, from + match[0].length, node.type.schema.marks.code)) continue;
        found.push(
          Decoration.inline(from, from + match[0].length, {
            class: "wiki-link",
            "data-href": WIKI_LINK_PREFIX + encodeURIComponent(title),
          }),
        );
      }
      return false;
    });
    return DecorationSet.create(doc, found);
  };
  return Extension.create({
    name: "wikiLinks",
    addProseMirrorPlugins: () => [
      new Plugin({
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
          handleClick(view, _pos, event) {
            const link = (event.target as HTMLElement).closest<HTMLElement>(".wiki-link");
            if (!link || event.button !== 0 || !view.state.selection.empty) return false;
            openNote(link.dataset.href!, event.metaKey || event.ctrlKey);
            return true;
          },
        },
      }),
    ],
    addKeyboardShortcuts() {
      return {
        // Links can't be reached with Tab inside text, so open the one at the caret.
        "Alt-Enter": ({ editor }) => {
          const at = editor.view.domAtPos(editor.state.selection.from).node;
          const el = at instanceof HTMLElement ? at : at.parentElement;
          const link = el?.closest<HTMLElement>(".wiki-link, a[href]");
          if (!link) return false;
          if (link.dataset.href) openNote(link.dataset.href, false);
          else window.open(link.getAttribute("href")!, "_blank", "noopener,noreferrer");
          return true;
        },
      };
    },
  });
}

// Pasted plain text is read as Markdown. Anything with its own formatting
// (copied from a web page, say) keeps the default handling.
const PasteMarkdown = Extension.create({
  name: "pasteMarkdown",
  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            const text = event.clipboardData?.getData("text/plain");
            if (!text || event.clipboardData?.getData("text/html")) return false;
            if (view.state.selection.$from.parent.type.spec.code) return false;
            const nodes = markdownToNodes(text.trim());
            const single = nodes.length === 1 && nodes[0].type === "paragraph";
            return editor.commands.insertContent(single ? (nodes[0].content ?? []) : nodes);
          },
        },
      }),
    ];
  },
});

export type SlashProps = SuggestionProps<EditorCommand, EditorCommand>;
export interface SlashHandlers {
  onChange: (props: SlashProps | null) => void;
  onKey: (event: KeyboardEvent) => boolean;
}

const slashMenu = (handlers: SlashHandlers) =>
  Extension.create({
    name: "slashMenu",
    addProseMirrorPlugins() {
      return [
        Suggestion<EditorCommand, EditorCommand>({
          editor: this.editor,
          char: "/",
          allow: ({ state, range }) => !state.doc.resolve(range.from).parent.type.spec.code,
          items: ({ query }) => {
            const q = query.toLowerCase();
            return COMMANDS.filter((c) => c.inMenu && `${c.label} ${c.keywords ?? ""}`.toLowerCase().includes(q));
          },
          command: ({ editor, range, props }) => {
            editor.chain().focus().deleteRange(range).run();
            props.run(editor);
          },
          render: () => ({
            onStart: handlers.onChange,
            onUpdate: handlers.onChange,
            onExit: () => handlers.onChange(null),
            onKeyDown: ({ event }) => handlers.onKey(event),
          }),
        }),
      ];
    },
  });

export const editorExtensions = (options: {
  openNote: (href: string, newTab: boolean) => void;
  slash: SlashHandlers;
}) => [
  ...noteSchemaExtensions,
  Placeholder.configure({ placeholder: "Write something, or type / for formatting" }),
  wikiLinks(options.openNote),
  PasteMarkdown,
  slashMenu(options.slash),
];
