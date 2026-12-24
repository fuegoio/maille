import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";

import type { BudgetPeriod } from "./types";

/**
 * The start of the budget period containing a date. Weeks are ISO weeks
 * starting on Monday; months and years are calendar periods. All math is
 * local-time calendar math, consistent with the rest of the app.
 */
export const startOfBudgetPeriod = (date: Date, period: BudgetPeriod): Date => {
  switch (period) {
    case "day":
      return startOfDay(date);
    case "week":
      return startOfWeek(date, { weekStartsOn: 1 });
    case "month":
      return startOfMonth(date);
    case "year":
      return startOfYear(date);
  }
};

/** The start of the period `amount` periods after the one containing date. */
export const addBudgetPeriods = (date: Date, period: BudgetPeriod, amount: number): Date => {
  switch (period) {
    case "day":
      return addDays(date, amount);
    case "week":
      return addWeeks(date, amount);
    case "month":
      return addMonths(date, amount);
    case "year":
      return addYears(date, amount);
  }
};

/**
 * The exclusive end of a period: the start of the next one. A period is
 * the half-open interval [periodStart, periodEnd).
 */
export const budgetPeriodEnd = (periodStart: Date, period: BudgetPeriod): Date =>
  addBudgetPeriods(periodStart, period, 1);

/**
 * Every period start in [from, to], aligned to period boundaries. The first
 * entry is the start of the period containing `from`; the last is the start
 * of the period containing `to`.
 */
export const budgetPeriodsBetween = (from: Date, to: Date, period: BudgetPeriod): Date[] => {
  const starts: Date[] = [];
  let current = startOfBudgetPeriod(from, period);
  const last = startOfBudgetPeriod(to, period);
  while (current <= last) {
    starts.push(current);
    current = addBudgetPeriods(current, period, 1);
  }
  return starts;
};

/**
 * A stable local-calendar-day key for a period start, used to match
 * overrides and levels. Dates round-trip through the API as UTC midnights
 * while period math is local, so matching compares calendar days rather
 * than exact instants.
 */
export const budgetPeriodKey = (periodStart: Date): string => format(periodStart, "yyyy-MM-dd");
