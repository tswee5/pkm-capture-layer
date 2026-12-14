import { describe, expect, it } from "vitest";
import { dayLabel, groupByDay } from "../../lib/feedDates";

const now = new Date(2026, 11, 14, 15, 0); // Mon Dec 14 2026, local
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString();

describe("dayLabel", () => {
  it("labels today, yesterday, older, and prior-year dates", () => {
    expect(dayLabel(new Date(2026, 11, 14, 1), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 13, 23), now)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 11, 8), now)).toBe("Tue, Dec 8");
    expect(dayLabel(new Date(2025, 11, 8), now)).toBe("Mon, Dec 8, 2025");
  });
});

describe("groupByDay", () => {
  const items = [
    { id: "a", t: at(2026, 11, 14, 14) },
    { id: "b", t: at(2026, 11, 14, 9) },
    { id: "c", t: at(2026, 11, 2) },
    { id: "d", t: at(2026, 10, 30) },
    { id: "e", t: at(2026, 10, 3) },
  ];
  const { days, months } = groupByDay(items, (i) => i.t, now);

  it("groups consecutive items on the same local day", () => {
    expect(days.map((d) => d.items.map((i) => i.id))).toEqual([["a", "b"], ["c"], ["d"], ["e"]]);
    expect(days[0].label).toBe("Today");
  });

  it("flags the first day of each month and counts items per month", () => {
    expect(days.map((d) => d.startsMonth)).toEqual([true, false, true, false]);
    expect(months).toEqual([
      { key: "2026-12", label: "Dec 2026", count: 3 },
      { key: "2026-11", label: "Nov 2026", count: 2 },
    ]);
  });

  it("handles an empty feed", () => {
    expect(groupByDay([], () => "", now)).toEqual({ days: [], months: [] });
  });
});
