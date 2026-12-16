"use client";

import { useState, type ReactNode } from "react";
import { useAppData } from "@/components/app/AppData";
import { SettingsMenu } from "@/components/app/SettingsMenu";
import { BackIcon } from "@/components/Icons";

// The list and the open item, side by side. Phones show one at a time; the
// hidden one stays mounted, so the list keeps its scroll position.
export function Panes({ list, detail, backLabel, onBack, hint }: {
  list: ReactNode;
  detail: ReactNode | null; // null = nothing open
  backLabel: string;
  onBack: () => void;
  hint: ReactNode;
}) {
  return (
    <>
      <section
        aria-label={backLabel}
        className={`min-w-0 flex-1 flex-col md:flex md:w-80 md:flex-none md:border-r md:border-border lg:w-88 xl:w-104 ${detail ? "hidden" : "flex"}`}
      >
        {list}
      </section>
      <section aria-label="Open item" className={`min-w-0 flex-1 flex-col md:flex ${detail ? "flex" : "hidden"}`}>
        {detail ? (
          <>
            <div className="flex items-center justify-between border-b border-border px-1 md:hidden">
              <button
                onClick={onBack}
                className="flex min-h-touch min-w-0 items-center gap-1 rounded-control px-2 text-sm font-medium text-text-primary"
              >
                <BackIcon />
                <span className="truncate">{backLabel}</span>
              </button>
              <SettingsMenu placement="header" />
            </div>
            <main className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-8">
              <div className="mx-auto max-w-2xl pb-16">{detail}</div>
            </main>
          </>
        ) : (
          <div className="m-auto px-6 text-center text-sm text-text-secondary">{hint}</div>
        )}
      </section>
    </>
  );
}

export function PaneHeader({ title, count, children }: { title: string; count?: number; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2 border-b border-border px-4 pb-2 pt-1 md:pt-3">
      <div className="flex min-h-touch items-center justify-between gap-3 md:min-h-9">
        <h1 className="min-w-0 truncate text-lg font-semibold tracking-tight">
          {title}
          {count !== undefined && <span className="ml-2 text-sm font-normal tabular-nums text-text-secondary">{count}</span>}
        </h1>
        <div className="-mr-3 md:hidden">
          <SettingsMenu placement="header" />
        </div>
      </div>
      {children}
    </header>
  );
}

export function DayHeading({ label, count }: { label: string; count?: number }) {
  return (
    <h2 className="sticky top-0 z-10 flex items-baseline gap-2 border-b border-border bg-bg px-4 py-2 text-sm font-semibold">
      {label}
      <span className="text-xs font-normal tabular-nums text-text-secondary">{count}</span>
    </h2>
  );
}

export function ShortcutHint({ triage = false }: { triage?: boolean }) {
  const keys = [
    ["J / K", "Next or previous"],
    ...(triage ? [["D", "Deep Dive"], ["S", "Surface"], ["P", "Purge"], ["U", "Undo"]] : []),
    ["O", "Open original"],
  ];
  return (
    <>
      <p>Pick an item to see its details.</p>
      <dl className="mx-auto mt-4 hidden w-fit grid-cols-[auto_auto] gap-x-4 gap-y-2 text-left [@media(hover:hover)]:grid">
        {keys.map(([key, label]) => (
          <div key={key} className="contents">
            <dt><kbd className="rounded border border-border px-1.5 py-0.5 text-xs text-text-primary">{key}</kbd></dt>
            <dd>{label}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

// Loading and error states, the same on every screen.
export function ListStatus() {
  const { items, loadError, load } = useAppData();
  if (loadError && !items) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 p-4 text-sm text-text-secondary">
        <p>Couldn&apos;t load your items: {loadError}.</p>
        <button
          onClick={load}
          className="min-h-touch rounded-control border border-border px-4 font-medium text-text-primary hover:border-accent"
        >
          Try again
        </button>
      </div>
    );
  }
  return <p className="p-4 text-sm text-text-secondary">Loading…</p>;
}

// Draws long lists a chunk at a time, starting over when resetKey changes.
const CHUNK = 40;
export function useChunks(total: number, resetKey = "") {
  const [state, setState] = useState({ key: resetKey, shown: CHUNK });
  const shown = state.key === resetKey ? state.shown : CHUNK;
  const showMore = () => setState({ key: resetKey, shown: shown + CHUNK });
  const more =
    shown < total ? (
      <button
        ref={(el) => {
          if (!el) return;
          const observer = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) showMore();
          });
          observer.observe(el);
          return () => observer.disconnect();
        }}
        onClick={showMore}
        className="min-h-touch w-full text-sm font-medium text-accent-text hover:underline"
      >
        Show more
      </button>
    ) : null;
  return { shown, more };
}
