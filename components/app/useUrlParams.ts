"use client";

import { useCallback } from "react";
import { useSearchParams } from "next/navigation";

type Patch = Record<string, string | null>;

// Reads and writes the query string without a server round trip: Next keeps
// useSearchParams in step with the native history API.
export function useUrlParams() {
  const params = useSearchParams();

  const hrefWith = useCallback(
    (patch: Patch) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const query = next.toString();
      return query ? `?${query}` : window.location.pathname;
    },
    [params],
  );

  const replace = useCallback(
    (patch: Patch) => window.history.replaceState({ ...window.history.state }, "", hrefWith(patch)),
    [hrefWith],
  );

  // Opening an item adds one history entry, however many are then looked at,
  // so Back always returns to the list.
  const open = useCallback(
    (key: string, id: string) => {
      if (params.get(key)) replace({ [key]: id });
      else window.history.pushState({ fromList: true }, "", hrefWith({ [key]: id }));
    },
    [params, hrefWith, replace],
  );

  const close = useCallback(
    (key: string) => {
      if (window.history.state?.fromList) window.history.back();
      else replace({ [key]: null });
    },
    [replace],
  );

  return { params, replace, open, close };
}
