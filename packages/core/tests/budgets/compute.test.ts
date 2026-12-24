import { describe, expect, it } from "vitest";

import { ActivityType, type ActivityStatus } from "@maille/core/activities";
import {
  computeBudgetSeries,
  type Budget,
  type BudgetActivity,
  type BudgetAdjustment,
  type BudgetLevel,
  type BudgetOverride,
} from "@maille/core/budgets";

const budget = (partial: Partial<Budget> = {}): Budget => ({
  id: "b",
  name: null,
  target: { type: ActivityType.EXPENSE, category: null },
  period: "month",
  carryoverWindow: 1,
  startDate: new Date(2026, 0, 1),
  endDate: null,
  ...partial,
});

const level = (
  amount: number,
  effectiveFrom: Date,
  id = `l${effectiveFrom.getTime()}`,
): BudgetLevel => ({ id, budget: "b", amount, effectiveFrom });

const override = (periodStart: Date, amount: number): BudgetOverride => ({
  id: `o${periodStart.getTime()}`,
  budget: "b",
  periodStart,
  amount,
});

const adjustment = (date: Date, delta: number): BudgetAdjustment => ({
  id: `a${date.getTime()}`,
  budget: "b",
  date,
  delta,
  note: null,
});

const activity = (
  date: Date,
  amount: number,
  status: ActivityStatus = "completed",
  category: string | null = null,
  type: ActivityType = ActivityType.EXPENSE,
): BudgetActivity => ({
  date,
  category,
  status,
  amounts: {
    [ActivityType.EXPENSE]: 0,
    [ActivityType.REVENUE]: 0,
    [ActivityType.INVESTMENT]: 0,
    [ActivityType.ASSET]: 0,
    [ActivityType.NEUTRAL]: 0,
    [type]: amount,
  },
});

const series = (
  b: Budget,
  activities: BudgetActivity[],
  from = new Date(2026, 0, 1),
  to = new Date(2026, 2, 31),
  levels: BudgetLevel[] = [level(100, new Date(2026, 0, 1))],
  overrides: BudgetOverride[] = [],
  adjustments: BudgetAdjustment[] = [],
) =>
  computeBudgetSeries({
    budget: b,
    levels,
    overrides,
    adjustments,
    activities,
    from,
    to,
  });

describe("computeBudgetSeries — levels", () => {
  it("applies the latest level in force at each period start", () => {
    const rows = series(budget(), [], new Date(2026, 0, 1), new Date(2026, 2, 31), [
      level(100, new Date(2026, 0, 1)),
      level(200, new Date(2026, 1, 1)),
    ]);
    expect(rows.map((r) => r.allowance)).toEqual([100, 200, 200]);
  });

  it("applies a mid-period effective date to the whole containing period", () => {
    const rows = series(budget(), [], new Date(2026, 0, 1), new Date(2026, 2, 31), [
      level(100, new Date(2026, 0, 1)),
      level(200, new Date(2026, 1, 15)),
    ]);
    expect(rows.map((r) => r.allowance)).toEqual([100, 200, 200]);
  });

  it("does not apply future-dated levels early", () => {
    const rows = series(budget(), [], new Date(2026, 0, 1), new Date(2026, 2, 31), [
      level(100, new Date(2026, 0, 1)),
      level(200, new Date(2026, 3, 1)),
    ]);
    expect(rows.map((r) => r.allowance)).toEqual([100, 100, 100]);
  });

  it("uses a level predating the budget start when it is the latest in force", () => {
    const rows = series(budget(), [], new Date(2026, 0, 1), new Date(2026, 0, 31), [
      level(100, new Date(2025, 5, 1)),
    ]);
    expect(rows[0]!.allowance).toBe(100);
  });
});

describe("computeBudgetSeries — overrides", () => {
  it("wins over levels for its period only", () => {
    const rows = series(
      budget(),
      [],
      new Date(2026, 0, 1),
      new Date(2026, 2, 31),
      [level(100, new Date(2026, 0, 1))],
      [override(new Date(2026, 1, 1), 500)],
    );
    expect(rows.map((r) => r.allowance)).toEqual([100, 500, 100]);
  });
});

describe("computeBudgetSeries — resetting budgets (window 1)", () => {
  it("computes each period independently", () => {
    const rows = series(budget(), [
      activity(new Date(2026, 0, 10), 30),
      activity(new Date(2026, 1, 10), 40),
    ]);
    expect(rows.map((r) => r.remaining)).toEqual([70, 60, 100]);
    expect(rows.map((r) => r.carriedOver)).toEqual([0, 0, 0]);
  });

  it("splits spent and planned by status", () => {
    const rows = series(budget(), [
      activity(new Date(2026, 0, 10), 30, "completed"),
      activity(new Date(2026, 0, 20), 20, "scheduled"),
    ]);
    expect(rows[0]!.spent).toBe(30);
    expect(rows[0]!.planned).toBe(20);
    expect(rows[0]!.remaining).toBe(70);
    expect(rows[0]!.projected).toBe(50);
  });
});

describe("computeBudgetSeries — rolling budgets", () => {
  it("carries unspent allowance inside a trailing window of N periods", () => {
    const rows = series(
      budget({ carryoverWindow: 3 }),
      [activity(new Date(2026, 0, 10), 30)],
      new Date(2026, 0, 1),
      new Date(2026, 3, 30),
    );
    // Jan: 100 - 30 = 70. Feb: 70 + 100 = 170. Mar: 170 + 100 = 270.
    // Apr: Jan expires out of the 3-month window: (100-30) drops, Feb+Mar+Apr remain.
    expect(rows.map((r) => r.remaining)).toEqual([70, 170, 270, 300]);
    expect(rows[3]!.carriedOver).toBe(200);
  });

  it("accumulates indefinitely when the window is null", () => {
    const rows = series(
      budget({ carryoverWindow: null }),
      [activity(new Date(2026, 0, 10), 30)],
      new Date(2026, 0, 1),
      new Date(2026, 3, 30),
    );
    expect(rows.map((r) => r.remaining)).toEqual([70, 170, 270, 370]);
  });

  it("never reaches before the budget start date", () => {
    const rows = series(
      budget({ carryoverWindow: null, startDate: new Date(2026, 1, 1) }),
      [activity(new Date(2026, 0, 10), 30)],
      new Date(2026, 0, 1),
      new Date(2026, 2, 31),
    );
    // January is before the budget start: no row, no spending counted.
    expect(rows.map((r) => r.periodStart.getMonth())).toEqual([1, 2]);
    expect(rows.map((r) => r.remaining)).toEqual([100, 200]);
  });

  it("subtracts planned amounts of earlier window periods in projected", () => {
    const rows = series(
      budget({ carryoverWindow: 3 }),
      [
        activity(new Date(2026, 0, 20), 30, "scheduled"),
        activity(new Date(2026, 1, 20), 10, "scheduled"),
      ],
      new Date(2026, 0, 1),
      new Date(2026, 1, 28),
    );
    // Feb remaining (actuals) = (100 - 0) + 100 = 200; projected subtracts
    // January's planned 30 and February's planned 10.
    expect(rows[1]!.remaining).toBe(200);
    expect(rows[1]!.projected).toBe(160);
  });
});

describe("computeBudgetSeries — adjustments", () => {
  it("adds deltas to the period and carries them inside the window", () => {
    const rows = series(
      budget({ carryoverWindow: 2 }),
      [],
      new Date(2026, 0, 1),
      new Date(2026, 2, 31),
      [level(100, new Date(2026, 0, 1))],
      [],
      [adjustment(new Date(2026, 0, 15), -50)],
    );
    expect(rows.map((r) => r.remaining)).toEqual([50, 150, 200]);
    expect(rows[0]!.adjustments).toBe(-50);
  });
});

describe("computeBudgetSeries — targets and range", () => {
  it("filters activities by category when set", () => {
    const rows = series(budget({ target: { type: ActivityType.EXPENSE, category: "groceries" } }), [
      activity(new Date(2026, 0, 10), 30, "completed", "groceries"),
      activity(new Date(2026, 0, 11), 99, "completed", "restaurants"),
      activity(new Date(2026, 0, 12), 50, "completed", null),
    ]);
    expect(rows[0]!.spent).toBe(30);
  });

  it("measures the target type's amount only", () => {
    const rows = series(budget({ target: { type: ActivityType.REVENUE, category: null } }), [
      activity(new Date(2026, 0, 10), 3000, "completed", null, ActivityType.REVENUE),
    ]);
    expect(rows[0]!.spent).toBe(3000);
    expect(rows[0]!.remaining).toBe(100 - 3000);
  });

  it("clamps the range to the budget bounds and includes the endDate period", () => {
    const rows = series(
      budget({ startDate: new Date(2026, 1, 15), endDate: new Date(2026, 2, 10) }),
      [],
      new Date(2026, 0, 1),
      new Date(2026, 5, 30),
    );
    expect(rows.map((r) => r.periodStart.getMonth())).toEqual([1, 2]);
  });

  it("returns no rows when the range is entirely outside the budget", () => {
    const rows = series(
      budget({ endDate: new Date(2025, 11, 31) }),
      [],
      new Date(2026, 0, 1),
      new Date(2026, 2, 31),
    );
    expect(rows).toEqual([]);
  });

  it("supports non-monthly periods", () => {
    const rows = series(
      budget({ period: "week", startDate: new Date(2026, 0, 5) }),
      [activity(new Date(2026, 0, 7), 10)],
      new Date(2026, 0, 5),
      new Date(2026, 0, 18),
      [level(50, new Date(2026, 0, 5))],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]!.periodStart.getDay()).toBe(1);
    expect(rows[0]!.remaining).toBe(40);
    expect(rows[1]!.remaining).toBe(50);
  });
});

describe("computeBudgetSeries — calendar-day matching", () => {
  it("matches overrides by calendar day, not exact instant", () => {
    // Clients anchor dates to local midnights, but matching must not depend
    // on the time of day: any instant on the period's first day matches.
    const midday = new Date(2026, 1, 1, 15, 30);
    const rows = series(
      budget(),
      [],
      new Date(2026, 0, 1),
      new Date(2026, 2, 31),
      [level(100, new Date(2026, 0, 1))],
      [override(midday, 500)],
    );
    expect(rows[0]!.allowance).toBe(100);
    expect(rows[1]!.allowance).toBe(500);
    expect(rows[2]!.allowance).toBe(100);
  });
});
