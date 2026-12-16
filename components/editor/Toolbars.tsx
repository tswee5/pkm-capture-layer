"use client";

import { useEffect, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { PHONE_TOOLS, SELECTION_TOOLS, type EditorCommand } from "./commands";

function Tools({ editor, tools }: { editor: Editor; tools: EditorCommand[] }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      tools.map((t) => `${t.active?.(e) ? "on" : "off"}${t.can && !t.can(e) ? " disabled" : ""}`).join(),
  }).split(",");
  return tools.map((tool, i) => (
    <button
      key={tool.id}
      type="button"
      aria-label={tool.label}
      title={tool.label}
      aria-pressed={tool.active ? state[i].startsWith("on") : undefined}
      disabled={state[i].endsWith("disabled")}
      onMouseDown={(e) => e.preventDefault()} // keeps the selection, and the phone keyboard
      onClick={() => tool.run(editor)}
      className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-control px-2 text-sm disabled:opacity-40 pointer-coarse:h-11 pointer-coarse:min-w-11 ${
        state[i].startsWith("on") ? "bg-accent text-white" : "text-text-primary hover:bg-bg"
      } ${tool.id === "bold" ? "font-bold" : tool.id === "italic" ? "italic" : tool.id === "strike" ? "line-through" : /^(undo|redo|bullets|todo|indent|outdent|quote)$/.test(tool.id) ? "text-xl leading-none" : ""}`}
    >
      {tool.icon}
    </button>
  ));
}

// With a mouse: appears over selected text.
export function SelectionToolbar({ editor }: { editor: Editor }) {
  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: "top", offset: 8, flip: true, shift: { padding: 8 } }}
      shouldShow={({ editor: e, state, from, to }) =>
        e.isFocused && from !== to && !!state.doc.textBetween(from, to).trim() && !e.isActive("codeBlock") && !e.isActive("verbatim")
      }
      className="z-30 pointer-coarse:hidden"
    >
      <div role="toolbar" aria-label="Format selection" className="flex max-w-[calc(100vw-1rem)] gap-0.5 overflow-x-auto rounded-control border border-border bg-surface p-1 shadow-lg">
        <Tools editor={editor} tools={SELECTION_TOOLS} />
      </div>
    </BubbleMenu>
  );
}

// How much of the window the on-screen keyboard covers.
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const measure = () => setHeight(Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop)));
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, []);
  return height;
}

const BAR = 53;

// With a touch screen: one scrolling row, right above the keyboard.
export function PhoneToolbar({ editor }: { editor: Editor }) {
  const keyboard = useKeyboardHeight();
  useEffect(() => {
    // Keep the line being typed above the keyboard and this bar.
    const room = { top: 16, left: 0, right: 0, bottom: keyboard + BAR + 16 };
    editor.setOptions({ editorProps: { ...editor.options.editorProps, scrollMargin: room, scrollThreshold: room } });
  }, [editor, keyboard]);
  return (
    <>
      <div aria-hidden="true" className="hidden pointer-coarse:block" style={{ height: keyboard + BAR }} />
      <div
        role="toolbar"
        aria-label="Formatting"
        style={{ bottom: keyboard }}
        className="fixed inset-x-0 z-30 hidden border-t border-border bg-surface pointer-coarse:flex"
      >
        <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto p-1">
          <Tools editor={editor} tools={PHONE_TOOLS} />
        </div>
        <button
          type="button"
          onClick={() => editor.commands.blur()}
          className="min-h-touch shrink-0 border-l border-border px-4 text-sm font-medium text-accent-text"
        >
          Done
        </button>
      </div>
    </>
  );
}
