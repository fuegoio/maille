import type { Activity, ActivityCategory } from "@maille/core/activities";
import type { BudgetActivity } from "@maille/core/budgets";

import { ActivityType } from "@maille/core/activities";
import { describe, expect, it } from "vitest";

import type { BudgetDetails } from "@/stores/budgets";

import { getBalanceTone, getMonthSummaryCategories } from "./budgets";

describe("getBalanceTone", () => {
  it("marks a positive balance as good", () => {
    expect(getBalanceTone(159.3)).toBe("good");
  });

  it("marks a zero balance as good", () => {
    expect(getBalanceTone(0)).toBe("good");
  });

  it("marks a negative balance as bad", () => {
    expect(getBalanceTone(-500)).toBe("bad");
  });
});

const makeCategory = (id: string, name: string): ActivityCategory => ({
  id,
  name,
  emoji: null,
  color: null,
});

const makeActivity = (overrides: Partial<Activity> = {}): Activity => ({
  id: "a",
  name: "Test",
  description: null,
  types: [],
  amounts: {
    [ActivityType.EXPENSE]: 0,
    [ActivityType.REVENUE]: 0,
    [ActivityType.INVESTMENT]: 0,
    [ActivityType.ASSET]: 0,
    [ActivityType.NEUTRAL]: 0,
  },
  date: new Date(2026, 5, 15),
  amount: 100,
  category: null,
  subcategory: null,
  project: null,
  depreciation: null,
  transactions: [],
  movements: [],
  sharing: [],
  status: "completed",
  history: [],
  ...overrides,
});

const makeBudget = (overrides: Partial<BudgetDetails> = {}): BudgetDetails => ({
  id: "b",
  target: { type: ActivityType.EXPENSE, category: "cat-1" },
  period: "month",
  carryoverWindow: 1,
  startDate: new Date(2026, 0, 1),
  endDate: null,
  levels: [],
  overrides: [],
  adjustments: [],
  ...overrides,
});

const monthDate = new Date(2026, 5, 1);
const noBudgetActivities: BudgetActivity[] = [];

describe("getMonthSummaryCategories", () => {
  const categories = [
    makeCategory("cat-1", "Groceries"),
    makeCategory("cat-2", "Housing"),
    makeCategory("cat-3", "Salary"),
  ];

  it("includes a category with an activity of the type in the month", () => {
    const activities = [
      makeActivity({
        category: "cat-1",
        types: [ActivityType.EXPENSE],
        date: new Date(2026, 5, 10),
      }),
    ];
    const result = getMonthSummaryCategories(
      categories,
      activities,
      [],
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result.map((c) => c.id)).toEqual(["cat-1"]);
  });

  it("excludes a category whose activity is in another month", () => {
    const activities = [
      makeActivity({
        category: "cat-1",
        types: [ActivityType.EXPENSE],
        date: new Date(2026, 4, 10),
      }),
    ];
    const result = getMonthSummaryCategories(
      categories,
      activities,
      [],
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result).toEqual([]);
  });

  it("excludes a category whose activity carries another type", () => {
    const activities = [
      makeActivity({
        category: "cat-1",
        types: [ActivityType.REVENUE],
        date: new Date(2026, 5, 10),
      }),
    ];
    const result = getMonthSummaryCategories(
      categories,
      activities,
      [],
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result).toEqual([]);
  });

  it("includes a budgeted category even without any activity", () => {
    const budgets = [makeBudget()];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result.map((c) => c.id)).toEqual(["cat-1"]);
  });

  it("excludes a budgeted category watched under another type", () => {
    const budgets = [makeBudget()];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.REVENUE,
    );
    expect(result).toEqual([]);
  });

  it("ignores budgets that are not month-based", () => {
    const budgets = [makeBudget({ period: "year" })];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result).toEqual([]);
  });

  it("ignores a month budget that has not started yet", () => {
    const budgets = [makeBudget({ startDate: new Date(2026, 7, 1) })];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result).toEqual([]);
  });

  it("does not add category rows for a whole-type budget", () => {
    const budgets = [
      makeBudget({ target: { type: ActivityType.EXPENSE, category: null } }),
    ];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result).toEqual([]);
  });

  it("sorts the categories by name", () => {
    const budgets = [
      makeBudget({
        id: "b1",
        target: { type: ActivityType.EXPENSE, category: "cat-3" },
      }),
      makeBudget({
        id: "b2",
        target: { type: ActivityType.EXPENSE, category: "cat-1" },
      }),
      makeBudget({
        id: "b3",
        target: { type: ActivityType.EXPENSE, category: "cat-2" },
      }),
    ];
    const result = getMonthSummaryCategories(
      categories,
      [],
      budgets,
      noBudgetActivities,
      monthDate,
      ActivityType.EXPENSE,
    );
    expect(result.map((c) => c.name)).toEqual([
      "Groceries",
      "Housing",
      "Salary",
    ]);
  });
});
