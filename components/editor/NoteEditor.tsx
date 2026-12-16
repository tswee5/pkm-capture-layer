"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { parseNote, serializeNote, settle, type ParsedNote } from "@/lib/editor/noteDoc";
import { editorExtensions, type SlashProps } from "./extensions";
import { SlashMenu } from "./SlashMenu";
import { PhoneToolbar, SelectionToolbar } from "./Toolbars";

export interface NoteEditorHandle {
  focus: () => void;
  show: (markdown: string) => void; // replaces the text without counting as an edit
}

// The live document: what you read is what you edit. Holds no saved state.
export function NoteEditor({ ref, initial, onEdit, openNote }: {
  ref: Ref<NoteEditorHandle>;
  initial: string; // Markdown
  onEdit: (read: () => string) => void; // read() gives the Markdown as of this edit
  openNote: (href: string, newTab: boolean) => void;
}) {
  const [slash, setSlash] = useState<{ props: SlashProps; index: number } | null>(null);
  const original = useRef<ParsedNote | null>(null);

  const [extensions] = useState(() => {
    let now: { props: SlashProps; index: number } | null = null; // for key presses, which arrive outside React
    const set = (next: typeof now) => {
      now = next;
      setSlash(next);
    };
    return editorExtensions({
      openNote,
      slash: {
        onChange: (props) => set(props?.items.length ? { props, index: 0 } : null),
        onKey: (event) => {
          if (!now) return false;
          const count = now.props.items.length;
          if (event.key === "ArrowDown") set({ ...now, index: (now.index + 1) % count });
          else if (event.key === "ArrowUp") set({ ...now, index: (now.index - 1 + count) % count });
          else if (event.key === "Enter" || event.key === "Tab") now.props.command(now.props.items[now.index]);
          else return false;
          return true;
        },
      },
    });
  });
  const [first] = useState(() => parseNote(initial));

  const editor = useEditor({
    extensions,
    content: first.doc,
    editorProps: {
      attributes: {
        "aria-label": "Note",
        "aria-multiline": "true",
        role: "textbox",
        class: "note-body note-editor focus-quiet outline-none text-base",
      },
    },
    onCreate: ({ editor: e }) => {
      original.current = settle(first, e.getJSON());
    },
    onUpdate: ({ editor: e }) => {
      const { doc } = e.state;
      const from = original.current ?? first;
      onEdit(() => serializeNote(doc.toJSON(), from));
    },
  });

  useImperativeHandle(ref, () => ({
    focus: () => {
      if (!editor) return;
      // Straight away, not on the next frame: no typed letters are lost, and
      // iOS only opens its keyboard during a tap or key press.
      editor.commands.setTextSelection(0);
      editor.view.focus();
    },
    show: (markdown) => {
      if (!editor) return;
      const parsed = parseNote(markdown);
      editor.commands.setContent(parsed.doc, { emitUpdate: false });
      original.current = settle(parsed, editor.getJSON());
    },
  }), [editor]);

  const focused = useEditorState({ editor, selector: ({ editor: e }) => e?.isFocused ?? false });
  if (!editor) return null;
  return (
    <>
      <EditorContent editor={editor} />
      {/* The rest of the page is a tap target too, as in any document. */}
      <div aria-hidden="true" className="min-h-40 cursor-text" onMouseDown={(e) => { e.preventDefault(); editor.commands.setTextSelection(editor.state.doc.content.size); editor.view.focus(); }} />
      <SelectionToolbar editor={editor} />
      {focused && <PhoneToolbar editor={editor} />}
      {slash && <SlashMenu slash={slash.props} index={slash.index} />}
    </>
  );
}
