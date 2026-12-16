// What the two depths are called and how they're ordered, everywhere.

import type { DepthFlag } from "../types";

export const READING_MODE_LABELS: Record<DepthFlag, string> = {
  surface: "Surface",
  deep: "Deep Dive",
};

export const READING_MODE_ORDER: DepthFlag[] = ["deep", "surface"];

export const READING_MODE_HINTS: Record<DepthFlag, string> = {
  surface: "Skim it, or discuss it in chat (S)",
  deep: "Read it fully (D)",
};
