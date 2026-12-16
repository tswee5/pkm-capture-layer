"use client";

import { useEffect, useState } from "react";
import { send } from "@/components/app/send";
import { NoteBody } from "@/components/NoteBody";
import type { NoteText } from "@/lib/editor/noteSaver";
import { shownText } from "@/lib/editor/noteText";
import { formatSavedDate } from "@/lib/feedDates";

interface Version {
  id: string;
  title: string;
  body: string;
  written_at: string;
}

function when(iso: string) {
  const time = new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const isToday = new Date(iso).toDateString() === new Date().toDateString();
  return `${isToday ? "Today" : formatSavedDate(iso)}, ${time}`;
}

// Older versions of a note. Opening one shows it; only Restore changes the note.
export function NoteHistory({ noteId, onRestore }: { noteId: string; onRestore: (version: NoteText) => Promise<void> }) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    send<Version[]>(`/api/notes/${noteId}/versions`).then((result) => {
      if (!current) return;
      if (result.error !== null) setError(result.error);
      else setVersions(result.data);
    });
    return () => {
      current = false;
    };
  }, [noteId]);

  if (error) return <p role="alert" className="text-sm">Couldn&apos;t load the history: {error}. Close this and try again.</p>;
  if (!versions) return <p className="text-sm text-text-secondary">Loading…</p>;
  if (versions.length === 0) {
    return <p className="text-sm text-text-secondary">No older versions yet. One is kept when you start editing, then at most every 10 minutes.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {versions.map((v) => {
        const text = shownText({ headline: v.title, personal_notes: v.body });
        const open = v.id === openId;
        return (
          <li key={v.id} className="rounded-control border border-border">
            <button
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : v.id)}
              className="flex min-h-touch w-full flex-col justify-center gap-0.5 rounded-control px-3 py-2 text-left hover:bg-bg"
            >
              <span className="text-sm font-medium">{when(v.written_at)}</span>
              <span className="w-full truncate text-xs text-text-secondary">{v.title}</span>
            </button>
            {open && (
              <div className="flex flex-col gap-3 border-t border-border p-3">
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await onRestore(text);
                    setBusy(false);
                  }}
                  className="min-h-9 w-fit rounded-control bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60 pointer-coarse:min-h-touch"
                >
                  {busy ? "Restoring…" : "Restore this version"}
                </button>
                {text.title && <h3 className="text-lg font-semibold wrap-anywhere">{text.title}</h3>}
                <NoteBody markdown={text.body} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
