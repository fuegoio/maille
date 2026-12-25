import type { Account } from "@maille/core/accounts";

import {
  ActivityType,
  type Activity,
  type ActivityCategory,
} from "@maille/core/activities";
import {
  budgetPeriodEnd,
  computeBudgetSeries,
  getActivityAttributedAmounts,
  startOfBudgetPeriod,
  type BudgetActivity,
  type BudgetPeriod,
  type BudgetPeriodRow,
} from "@maille/core/budgets";
import { format } from "date-fns";
import { useMemo } from "react";

import { useAccounts } from "@/stores/accounts";
import { useActivities } from "@/stores/activities";
import { useAuth } from "@/stores/auth";
import { useBudgets, type BudgetDetails } from "@/stores/budgets";

export const BUDGET_TYPE_LABELS: Record<ActivityType, string> = {
  [ActivityType.EXPENSE]: "Expenses",
  [ActivityType.REVENUE]: "Revenue",
  [ActivityType.INVESTMENT]: "Investments",
  [ActivityType.ASSET]: "Assets",
  [ActivityType.NEUTRAL]: "Neutral",
};

export const BUDGET_PERIOD_LABELS = {
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
  year: "Yearly",
} as const;

/** Singular noun for a period column header: "Month" for monthly budgets. */
export const BUDGET_PERIOD_NOUNS: Record<BudgetPeriod, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
  year: "Year",
};

/** A human label for a period start: "March 2026", "Week of Mar 9", ... */
export const formatPeriodStart = (
  periodStart: Date,
  period: BudgetPeriod,
): string => {
  switch (period) {
    case "day":
      return format(periodStart, "EEE d MMM yyyy");
    case "week":
      return `Week of ${format(periodStart, "d MMM yyyy")}`;
    case "month":
      return format(periodStart, "MMMM yyyy");
    case "year":
      return format(periodStart, "yyyy");
  }
};

/** The owner's share of an account: their sharing record, else the whole. */
export const getAccountProportion = (
  account: Account,
  userId: string,
): number =>
  account.sharing.find((s) => s.sharedWith === userId)?.proportion ?? 1;

/** A display name for a budget: its target's category name, else the
 *  activity type label. Budgets have no name of their own. */
export const getBudgetLabel = (
  budget: BudgetDetails,
  categories: { id: string; name: string; emoji: string | null }[],
): string => {
  const category = categories.find((c) => c.id === budget.target.category);
  if (category) return category.name;
  return BUDGET_TYPE_LABELS[budget.target.type];
};

/** Activities as consumed by budget computation, with attributed amounts. */
export const toBudgetActivity = (
  activity: Activity,
  accounts: Account[],
  userId: string,
): BudgetActivity => ({
  date: activity.date,
  category: activity.category,
  status: activity.status,
  amounts: getActivityAttributedAmounts(
    activity.transactions,
    accounts.map((account) => ({
      id: account.id,
      type: account.type,
      proportion: getAccountProportion(account, userId),
    })),
  ),
});

/** Every activity with its attributed amounts, computed once for all budgets. */
export const useBudgetActivities = (): BudgetActivity[] => {
  const activities = useActivities((state) => state.activities);
  const accounts = useAccounts((state) => state.accounts);
  const userId = useAuth((state) => state.user?.id);

  return useMemo(() => {
    if (!userId) return [];
    return getBudgetActivities(activities, accounts, userId);
  }, [activities, accounts, userId]);
};

/**
 * Module-level cache: store arrays are referentially stable between
 * changes, so every budget consumer (list, detail, each month row) shares
 * one attribution pass.
 */
let attributionCache: {
  activities: Activity[];
  accounts: Account[];
  userId: string;
  result: BudgetActivity[];
} | null = null;

export const getBudgetActivities = (
  activities: Activity[],
  accounts: Account[],
  userId: string,
): BudgetActivity[] => {
  if (
    attributionCache &&
    attributionCache.activities === activities &&
    attributionCache.accounts === accounts &&
    attributionCache.userId === userId
  ) {
    return attributionCache.result;
  }
  const result = activities.map((activity) =>
    toBudgetActivity(activity, accounts, userId),
  );
  attributionCache = { activities, accounts, userId, result };
  return result;
};

export const computeRows = (
  budget: BudgetDetails,
  activities: BudgetActivity[],
  from: Date,
  to: Date,
): BudgetPeriodRow[] =>
  computeBudgetSeries({
    budget,
    levels: budget.levels,
    overrides: budget.overrides,
    adjustments: budget.adjustments,
    activities,
    from,
    to,
  });

/** The row of the period containing `date` (today by default). */
export const computeCurrentRow = (
  budget: BudgetDetails,
  activities: BudgetActivity[],
  date: Date = new Date(),
): BudgetPeriodRow | undefined => {
  const periodStart = startOfBudgetPeriod(date, budget.period);
  return computeRows(budget, activities, periodStart, periodStart)[0];
};

/** The share of the available allowance that is spent, 0 when none is set. */
export const getUtilization = (row: BudgetPeriodRow): number => {
  const available = row.allowance + row.carriedOver + row.adjustments;
  if (available <= 0) return row.spent > 0 ? 1 : 0;
  return row.spent / available;
};

export type BudgetStatus = "ok" | "near" | "over";

export const getBudgetStatus = (
  row: BudgetPeriodRow,
  type: ActivityType,
): BudgetStatus => {
  const utilization = getUtilization(row);
  // Exceeding a revenue target is the goal, not a failure: past the
  // target the ring stays on the type color instead of warning.
  if (type === ActivityType.REVENUE && utilization > 1) return "ok";
  if (utilization > 1) return "over";
  if (utilization >= 0.8) return "near";
  return "ok";
};

/**
 * The semantic tone of a balance: "good" renders green when the amount is
 * positive or zero (within the allowance), "bad" renders red when it is
 * negative (over it). Used for remaining and projected — spent itself
 * stays neutral.
 */
export const getBalanceTone = (amount: number): "good" | "bad" =>
  amount < 0 ? "bad" : "good";

/** The text class for a balance tone: the product's positive green or red. */
export const BALANCE_TONE_CLASS: Record<"good" | "bad", string> = {
  good: "text-activity-revenue",
  bad: "text-destructive",
};

/**
 * The month budgets matching a summary row (a type, or a type + category
 * pair), most constraining first. Only month-based budgets produce rings.
 */
export const getMonthBudgetRows = (
  budgets: BudgetDetails[],
  activities: BudgetActivity[],
  monthDate: Date,
  type: ActivityType,
  category: string | null,
): { budget: BudgetDetails; row: BudgetPeriodRow }[] => {
  const monthStart = startOfBudgetPeriod(monthDate, "month");
  return budgets
    .filter(
      (budget) =>
        budget.period === "month" &&
        budget.target.type === type &&
        budget.target.category === category,
    )
    .map((budget) => ({
      budget,
      row: computeRows(budget, activities, monthStart, monthStart)[0],
    }))
    .filter(
      (entry): entry is { budget: BudgetDetails; row: BudgetPeriodRow } =>
        entry.row !== undefined,
    )
    .sort((a, b) => getUtilization(b.row) - getUtilization(a.row));
};

/** Hook form of getMonthBudgetRows over the stores. */
export const useMonthBudgetRows = (
  monthDate: Date,
  type: ActivityType,
  category: string | null,
) => {
  const budgets = useBudgets((state) => state.budgets);
  const activities = useBudgetActivities();
  return useMemo(
    () => getMonthBudgetRows(budgets, activities, monthDate, type, category),
    [budgets, activities, monthDate, type, category],
  );
};

/**
 * The categories of a month summary type section: those with activities of
 * the type in the month, plus those watched by a month-based budget for the
 * (type, category) pair — a budgeted category stays visible even before
 * anything is spent. Whole-type budgets (no category) only mark the type
 * header row, never a category. Sorted by name.
 */
export const getMonthSummaryCategories = (
  categories: ActivityCategory[],
  activities: Activity[],
  budgets: BudgetDetails[],
  budgetActivities: BudgetActivity[],
  monthDate: Date,
  type: ActivityType,
): ActivityCategory[] =>
  categories
    .filter(
      (category) =>
        activities.some(
          (activity) =>
            activity.category === category.id &&
            activity.types.includes(type) &&
            activity.date.getMonth() === monthDate.getMonth() &&
            activity.date.getFullYear() === monthDate.getFullYear(),
        ) ||
        getMonthBudgetRows(
          budgets,
          budgetActivities,
          monthDate,
          type,
          category.id,
        ).length > 0,
    )
    .sort((a, b) => a.name.localeCompare(b.name));

export { budgetPeriodEnd };
