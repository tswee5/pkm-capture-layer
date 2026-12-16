"use client";

import { READING_MODE_HINTS, READING_MODE_LABELS, READING_MODE_ORDER } from "@/lib/depth";
import type { DepthFlag } from "@/types";

const base = "min-h-9 rounded-control border px-3 text-sm font-medium pointer-coarse:min-h-touch";

// The three decisions: Deep Dive, Surface, Purge.
export function TriageButtons({ depth, onDepth, onPurge }: {
  depth: DepthFlag | null;
  onDepth: (depth: DepthFlag | null) => void;
  onPurge: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {READING_MODE_ORDER.map((mode) => (
        <button
          key={mode}
          onClick={() => onDepth(depth === mode ? null : mode)}
          aria-pressed={depth === mode}
          title={READING_MODE_HINTS[mode]}
          className={`${base} ${
            depth === mode
              ? mode === "deep" ? "border-deep bg-deep text-white" : "border-accent bg-accent text-white"
              : "border-border text-text-primary hover:border-accent-text"
          }`}
        >
          {READING_MODE_LABELS[mode]}
        </button>
      ))}
      <button
        onClick={onPurge}
        title="Remove it. You can undo this or restore it later (P)"
        className={`${base} border-border text-text-secondary hover:border-purge-text hover:text-purge-text`}
      >
        Purge
      </button>
    </div>
  );
}
