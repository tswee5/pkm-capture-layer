import type { Metadata } from "next";
import { NotesView } from "@/components/app/NotesView";

export const metadata: Metadata = { title: "Notes · Capture" };

export default function NotesPage() {
  return <NotesView />;
}
