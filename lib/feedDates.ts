// Groups the feed (already sorted newest-first by last_captured_at) into
// day sections with month boundaries, so the dashboard can render date
// markers and a "jump to" month list. Pure and Next-free so it's testable.

export interface DayGroup<T> {
  key: string; // YYYY-MM-DD in local time
  monthKey: string; // YYYY-MM
  label: string; // "Today", "Yesterday", "Mon, Dec 8", "Mon, Dec 8, 2025"
  startsMonth: boolean; // first day group of its month in this list
  monthLabel: string; // "December 2026"
  items: T[];
}

export interface MonthMarker {
  key: string; // YYYY-MM
  label: string; // "Dec 2026" (short, for the jump list)
  count: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(d: Date, now: Date = new Date()): string {
  const key = localDayKey(d);
  if (key === localDayKey(now)) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (key === localDayKey(y)) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("en-US", opts);
}

export function groupByDay<T>(
  items: T[],
  dateOf: (item: T) => string,
  now: Date = new Date(),
): { days: DayGroup<T>[]; months: MonthMarker[] } {
  const days: DayGroup<T>[] = [];
  const months: MonthMarker[] = [];
  const seenMonths = new Set<string>();

  for (const item of items) {
    const d = new Date(dateOf(item));
    const key = localDayKey(d);
    const last = days[days.length - 1];
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      const monthKey = key.slice(0, 7);
      const startsMonth = !seenMonths.has(monthKey);
      seenMonths.add(monthKey);
      days.push({
        key,
        monthKey,
        label: dayLabel(d, now),
        startsMonth,
        monthLabel: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        items: [item],
      });
      if (startsMonth) {
        months.push({
          key: monthKey,
          label: d.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
          count: 0,
        });
      }
    }
    months.find((m) => m.key === key.slice(0, 7))!.count++;
  }

  return { days, months };
}

// Time today, date otherwise.
export function formatSavedDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  const year = d.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year });
}
