import { describe, expect, it } from "vitest";

import {
  addBudgetPeriods,
  budgetPeriodEnd,
  budgetPeriodsBetween,
  startOfBudgetPeriod,
} from "@maille/core/budgets";

describe("startOfBudgetPeriod", () => {
  it("aligns days to midnight", () => {
    const result = startOfBudgetPeriod(new Date(2026, 2, 15, 13, 45), "day");
    expect(result.getHours()).toBe(0);
    expect(result.getDate()).toBe(15);
  });

  it("aligns weeks to ISO Monday", () => {
    // 2026-03-15 is a Sunday; its ISO week starts Monday 2026-03-09.
    const sunday = startOfBudgetPeriod(new Date(2026, 2, 15, 10), "week");
    expect(sunday.getDay()).toBe(1);
    expect(sunday.getDate()).toBe(9);

    // A Monday belongs to its own week.
    const monday = startOfBudgetPeriod(new Date(2026, 2, 9, 10), "week");
    expect(monday.getDate()).toBe(9);
  });

  it("aligns months and years to calendar boundaries", () => {
    expect(startOfBudgetPeriod(new Date(2026, 2, 15), "month").getDate()).toBe(1);
    const year = startOfBudgetPeriod(new Date(2026, 2, 15), "year");
    expect(year.getMonth()).toBe(0);
    expect(year.getDate()).toBe(1);
  });
});

describe("addBudgetPeriods", () => {
  it("crosses month and year boundaries", () => {
    const jan31 = new Date(2026, 0, 31);
    // date-fns addMonths clamps: Jan 31 + 1 month = Feb 28 (2026 not leap).
    expect(addBudgetPeriods(jan31, "month", 1).getMonth()).toBe(1);
    expect(addBudgetPeriods(new Date(2026, 11, 15), "month", 1).getFullYear()).toBe(2027);
    expect(addBudgetPeriods(new Date(2026, 5, 15), "year", 1).getFullYear()).toBe(2027);
  });

  it("crosses ISO week boundaries", () => {
    const monday = startOfBudgetPeriod(new Date(2026, 2, 9), "week");
    const next = addBudgetPeriods(monday, "week", 1);
    expect(next.getDay()).toBe(1);
    expect(next.getDate()).toBe(16);
  });
});

describe("budgetPeriodEnd", () => {
  it("is the exclusive start of the next period", () => {
    const start = startOfBudgetPeriod(new Date(2026, 2, 15), "month");
    const end = budgetPeriodEnd(start, "month");
    expect(end.getMonth()).toBe(3);
    expect(end.getDate()).toBe(1);
  });
});

describe("budgetPeriodsBetween", () => {
  it("enumerate every period start touching the range", () => {
    const starts = budgetPeriodsBetween(new Date(2026, 0, 15), new Date(2026, 2, 10), "month");
    expect(starts.map((d) => d.getMonth())).toEqual([0, 1, 2]);
  });

  it("handles a single day range", () => {
    const starts = budgetPeriodsBetween(
      new Date(2026, 2, 15, 10),
      new Date(2026, 2, 15, 18),
      "day",
    );
    expect(starts).toHaveLength(1);
  });

  it("aligns the first entry to the period containing from", () => {
    // Wednesday 2026-03-11 to Friday 2026-03-13: same ISO week (Monday 03-09).
    const starts = budgetPeriodsBetween(new Date(2026, 2, 11), new Date(2026, 2, 13), "week");
    expect(starts).toHaveLength(1);
    expect(starts[0]!.getDay()).toBe(1);
    expect(starts[0]!.getDate()).toBe(9);
  });

  it("spans every week the range touches", () => {
    // Sunday 2026-03-15 and Friday 2026-03-20 are in different ISO weeks.
    const starts = budgetPeriodsBetween(new Date(2026, 2, 15), new Date(2026, 2, 20), "week");
    expect(starts.map((d) => d.getDate())).toEqual([9, 16]);
  });
});
