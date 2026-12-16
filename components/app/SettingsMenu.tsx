"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/components/app/AppData";
import { SettingsIcon } from "@/components/Icons";
import { createClient } from "@/lib/supabase/client";

const row = "flex min-h-touch w-full items-center rounded-control px-3 text-left text-sm text-text-primary hover:bg-bg disabled:opacity-60";

// Account, X connection and sign out. In the sidebar on wide screens and in
// each pane's header on phones.
export function SettingsMenu({ placement }: { placement: "sidebar" | "header" }) {
  const { userEmail, syncState, syncX } = useAppData();
  const [open, setOpen] = useState(false);
  const needsX = syncState === "error" || syncState === "disconnected";

  const signOut = async () => {
    await createClient().auth.signOut();
    window.location.href = "/";
  };

  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={syncState === "error" ? "Settings, X needs reconnecting" : "Settings"}
        className={`relative flex items-center rounded-control text-text-secondary hover:bg-surface hover:text-text-primary ${
          placement === "sidebar"
            ? "min-h-touch w-full justify-center gap-3 px-3 text-sm lg:justify-start"
            : "h-11 w-11 justify-center"
        }`}
      >
        <span className="relative">
          <SettingsIcon />
          {syncState === "error" && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-purge" />}
        </span>
        {placement === "sidebar" && <span className="hidden lg:inline">Settings</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className={`absolute z-40 w-64 rounded-control border border-border bg-surface p-1 shadow-lg ${
              placement === "sidebar" ? "bottom-full left-0 mb-1" : "right-0 top-full mt-1"
            }`}
          >
            {userEmail && (
              <p className="px-3 py-2 text-xs text-text-secondary">
                Signed in as <span className="block text-sm text-text-primary wrap-anywhere">{userEmail}</span>
              </p>
            )}
            <div className="border-t border-border py-1">
              <p className="px-3 pt-2 text-xs text-text-secondary">
                X bookmarks:{" "}
                {{ idle: "connected", syncing: "syncing…", error: "last sync failed", disconnected: "not connected" }[syncState]}
              </p>
              {needsX && (
                // A full page load on purpose: this leaves the app for X's login.
                <a href="/api/auth/twitter" className={row}>
                  {syncState === "error" ? "Reconnect X" : "Connect X"}
                </a>
              )}
              {syncState !== "disconnected" && (
                <button onClick={() => syncX(true)} disabled={syncState === "syncing"} className={row}>
                  {syncState === "error" ? "Try syncing again" : "Sync X now"}
                </button>
              )}
            </div>
            <div className="border-t border-border pt-1">
              <Link href="/purged" onClick={() => setOpen(false)} className={row}>
                Purged items
              </Link>
              <button onClick={signOut} className={row}>
                Sign out
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
