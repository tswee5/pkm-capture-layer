"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useAppData } from "@/components/app/AppData";
import { Dialog } from "@/components/app/Dialog";
import { FolderTree } from "@/components/app/FolderTree";
import { SettingsMenu } from "@/components/app/SettingsMenu";
import { InboxIcon, LibraryIcon, NoteIcon, PlusIcon } from "@/components/Icons";
import { QuickCapture } from "@/components/QuickCapture";
import { inInbox } from "@/lib/library";

const DESTINATIONS = [
  { href: "/inbox", label: "Inbox", Icon: InboxIcon },
  { href: "/library", label: "Library", Icon: LibraryIcon },
  { href: "/notes", label: "Notes", Icon: NoteIcon },
];

// Wide screens: sidebar | list | open item. Tablets: the sidebar shrinks to
// icons. Phones: one pane at a time above a bottom bar.
export function AppShell({ children }: { children: React.ReactNode }) {
  const { items, tags, createTag, capture, captureDialog, newNote } = useAppData();
  const pathname = usePathname();
  const params = useSearchParams();
  const inboxCount = useMemo(() => items?.filter(inInbox).length ?? 0, [items]);

  const onNotes = pathname === "/notes";
  const openNote = onNotes ? items?.find((a) => a.id === params.get("note")) : undefined;
  const activeFolder = !onNotes ? null : openNote ? (openNote.folder_id ?? "general") : params.get("folder");
  // A new note lands in the folder you're looking at.
  const noteFolder = activeFolder === "general" ? null : activeFolder;

  const openCapture = () => {
    captureDialog.current?.showModal();
    captureDialog.current?.querySelector("input")?.focus(); // not Close, the first control
  };

  return (
    <div className="flex h-dvh w-full flex-col md:flex-row">
      <div className="hidden w-18 shrink-0 flex-col gap-1 border-r border-border p-2 md:flex lg:w-60">
        <span className="hidden px-3 py-2 text-lg font-semibold tracking-tight lg:block">Capture</span>
        <button
          onClick={openCapture}
          aria-label="Save a link or write a note"
          className="mb-2 flex min-h-touch items-center justify-center gap-2 rounded-control bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover"
        >
          <PlusIcon />
          <span className="hidden lg:inline">New</span>
        </button>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {DESTINATIONS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`flex min-h-touch flex-col items-center justify-center gap-0.5 rounded-control text-xs font-medium lg:min-h-9 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm lg:pointer-coarse:min-h-touch ${
                pathname === href ? "bg-surface text-text-primary" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon />
              {label}
              {href === "/inbox" && inboxCount > 0 && (
                <span className="hidden text-xs tabular-nums text-text-secondary lg:ml-auto lg:inline">{inboxCount}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="mt-1 hidden min-h-0 flex-1 overflow-y-auto lg:block">
          <FolderTree activeId={activeFolder} />
        </div>
        <div className="mt-auto">
          <SettingsMenu placement="sidebar" />
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1">{children}</div>

      <nav aria-label="Main" className="grid shrink-0 grid-cols-4 items-center border-t border-border bg-bg px-2 py-1 md:hidden">
        {DESTINATIONS.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-control text-xs font-medium ${
              pathname === href ? "text-text-primary" : "text-text-secondary"
            }`}
          >
            <Icon />
            {label}
          </Link>
        ))}
        <button
          onClick={openCapture}
          aria-label="Save a link or write a note"
          className="flex h-11 w-14 items-center justify-center justify-self-center rounded-full bg-accent text-white"
        >
          <PlusIcon className="h-6 w-6" />
        </button>
      </nav>

      {/* Full screen on phones, so the keyboard never covers the fields. */}
      <Dialog
        ref={captureDialog}
        title="Save a link"
        className="h-dvh max-h-none w-full md:mx-auto md:mt-24 md:h-fit md:w-lg md:overflow-visible md:rounded-card md:border md:border-border"
      >
        <QuickCapture
          allTags={tags}
          onCreateTag={createTag}
          onCapture={async (input) => {
            const error = await capture(input);
            if (!error) captureDialog.current?.close();
            return error;
          }}
          onWriteNote={() => {
            captureDialog.current?.close();
            newNote(noteFolder);
          }}
        />
      </Dialog>
    </div>
  );
}
