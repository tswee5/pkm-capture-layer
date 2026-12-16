"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { SlashProps } from "./extensions";

// The list that opens when you type "/". The text keeps focus; arrow keys
// and Enter are passed in from the editor.
export function SlashMenu({ slash, index }: { slash: SlashProps; index: number }) {
  const list = useRef<HTMLUListElement>(null);
  const { mount } = slash;
  useEffect(() => mount(list.current!), [mount]);
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);
  return createPortal(
    <ul
      ref={list}
      role="listbox"
      aria-label="Insert"
      className="z-30 max-h-64 w-56 overflow-y-auto rounded-control border border-border bg-surface p-1 shadow-lg"
    >
      {slash.items.map((item, i) => (
        <li
          key={item.id}
          role="option"
          aria-selected={i === index}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => slash.command(item)}
          className={`flex min-h-9 cursor-pointer items-center gap-3 rounded-control px-2 text-sm pointer-coarse:min-h-touch ${
            i === index ? "bg-bg" : "hover:bg-bg"
          }`}
        >
          <span aria-hidden="true" className="w-6 text-center text-text-secondary">{item.icon}</span>
          {item.label}
        </li>
      ))}
    </ul>,
    document.body, // where mount() positions it
  );
}
