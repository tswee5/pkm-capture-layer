"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

const WIDTH = 288;
const GAP = 4;
const EDGE = 8;

// A menu attached to a button. Built on the browser's popover feature, which
// draws it above everything (so a scrolling list can't cut it off) and closes it
// on Escape or a click elsewhere. With `sheet`, phones show it as a bottom sheet.
export function Popover({ label, button, buttonClass, title, sheet = false, children }: {
  label: string;
  button: ReactNode;
  buttonClass: string;
  title?: string;
  sheet?: boolean;
  children: (close: () => void) => ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const place = () => {
    const el = panel.current;
    const box = trigger.current?.getBoundingClientRect();
    if (!el || !box) return;
    if (sheet && window.innerWidth < 768) {
      Object.assign(el.style, { inset: "auto 0 0 0", width: "100%", height: "85dvh", maxHeight: "85dvh" });
      return;
    }
    const below = window.innerHeight - box.bottom - GAP - EDGE;
    const above = box.top - GAP - EDGE;
    const down = below >= 320 || below >= above;
    Object.assign(el.style, {
      inset: "auto",
      top: down ? `${box.bottom + GAP}px` : "auto",
      bottom: down ? "auto" : `${window.innerHeight - box.top + GAP}px`,
      left: `${Math.max(EDGE, Math.min(box.left, window.innerWidth - WIDTH - EDGE))}px`,
      width: `${WIDTH}px`,
      height: "auto",
      maxHeight: `${Math.min(down ? below : above, 440)}px`,
    });
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-label={label}
        aria-expanded={open}
        title={title}
        className={buttonClass}
      >
        {button}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        onBeforeToggle={(e) => {
          if (e.target !== e.currentTarget) return;
          const next = e.newState === "open";
          if (next) place();
          queueMicrotask(() => flushSync(() => setOpen(next)));
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.stopPropagation(); // closes this, not what's behind it
        }}
        className={`overflow-y-auto border border-border bg-surface text-left text-text-primary shadow-lg ${
          sheet ? "rounded-t-card p-3 max-md:backdrop:bg-black/60 md:rounded-control md:p-2" : "rounded-control p-1"
        }`}
      >
        {open && children(() => document.getElementById(id)?.hidePopover())}
      </div>
    </>
  );
}

export function MenuItem({ onClick, href, danger, children }: {
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  children: ReactNode;
}) {
  const style = `flex min-h-9 w-full items-center gap-2 rounded-control px-3 py-1 text-left text-sm hover:bg-bg pointer-coarse:min-h-touch ${
    danger ? "text-purge-text" : "text-text-primary"
  }`;
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={style}>
      {children}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={style}>
      {children}
    </button>
  );
}
