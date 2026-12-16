import type { Metadata } from "next";
import { InboxView } from "@/components/app/InboxView";

export const metadata: Metadata = { title: "Inbox · Capture" };

export default function InboxPage() {
  return <InboxView />;
}
