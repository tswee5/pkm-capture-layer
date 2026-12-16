"use client";

import type { ReactNode, RefObject } from "react";

// Built on the browser's own <dialog>, which keeps keyboard focus inside,
// closes on Escape and blocks the page behind. Open it by calling
// ref.current.showModal() inside the tap handler: iOS only shows the keyboard
// for a focus that happens during a tap. Contents stay mounted while closed, so
// half-typed text survives closing it by accident.
export function Dialog({
  ref,
  title,
  className = "",
  onClose,
  children,
}: {
  ref: RefObject<HTMLDialogElement | null>;
  title: string;
  className?: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className={`max-w-none bg-surface text-text-primary backdrop:bg-black/60 ${className}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border py-1 pl-4 pr-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="min-h-touch rounded-control px-3 text-sm text-text-secondary hover:text-text-primary"
        >
          Close
        </button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  );
}
