import type { Metadata } from "next";
import { PurgedView } from "@/components/app/PurgedView";

export const metadata: Metadata = { title: "Purged items · Capture" };

export default function PurgedPage() {
  return <PurgedView />;
}
