"use client";

import { useEffect, useRef } from "react";
import { shortcutFor, type ShortcutAction } from "@/lib/shortcuts";

export function useShortcuts(run: (action: ShortcutAction) => void) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const overlay = !!document.querySelector("dialog[open], [popover]:popover-open, [role=dialog]");
      const action = shortcutFor(
        { key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, isComposing: e.isComposing, defaultPrevented: e.defaultPrevented, target: e.target as HTMLElement },
        overlay,
      );
      if (!action) return;
      e.preventDefault();
      latest.current(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
