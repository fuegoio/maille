import _ from "lodash";

import {
  addBudgetPeriods,
  budgetPeriodEnd,
  budgetPeriodKey,
  budgetPeriodsBetween,
  startOfBudgetPeriod,
} from "./periods";
import type {
  Budget,
  BudgetActivity,
  BudgetAdjustment,
  BudgetLevel,
  BudgetOverride,
  BudgetPeriodRow,
} from "./types";

export type ComputeBudgetSeriesArgs = {
  budget: Budget;
  levels: BudgetLevel[];
  overrides: BudgetOverride[];
  adjustments: BudgetAdjustment[];
  activities: BudgetActivity[];
  /** The range to produce rows for, clamped to the budget's own bounds. */
  from: Date;
  to: Date;
};

type PeriodBase = {
  periodStart: Date;
  allowance: number;
  spent: number;
  planned: number;
  adjustments: number;
};

const maxDate = (a: Date, b: Date): Date => (a >= b ? a : b);
const minDate = (a: Date, b: Date): Date => (a <= b ? a : b);

/**
 * The allowance of a period: its override when one exists, otherwise the
 * latest level whose effective period starts on or before this period.
 * A level applies from the start of the period containing its effectiveFrom
 * date, so a mid-period date changes the whole containing period.
 */
const resolveAllowance = (
  periodStart: Date,
  period: Budget["period"],
  levels: BudgetLevel[],
  overrides: BudgetOverride[],
): number => {
  const override = overrides.find(
    (o) => budgetPeriodKey(o.periodStart) === budgetPeriodKey(periodStart),
  );
  if (override) return override.amount;

  let amount = 0;
  let latest = -Infinity;
  for (const level of levels) {
    const effectivePeriod = startOfBudgetPeriod(level.effectiveFrom, period).getTime();
    if (effectivePeriod <= periodStart.getTime() && effectivePeriod > latest) {
      latest = effectivePeriod;
      amount = level.amount;
    }
  }
  return amount;
};

/**
 * A budget's timeline: one row per period in [from, to], clamped to the
 * budget's start and end dates (the period containing endDate is included).
 *
 * Everything derives from one summation over the carryover window W(p):
 * the trailing `carryoverWindow` periods ending at p (all periods since the
 * budget start when the window is null). Resetting budgets are windows of
 * one period, rolling budgets windows of N, sinking funds an unbounded
 * window — a single code path.
 *
 * remaining(p) = Σ_{q in W(p)} (allowance(q) − spent(q) + adjustments(q))
 * projected(p) = remaining(p) − Σ_{q in W(p)} planned(q)
 *
 * Planned amounts of earlier window periods are subtracted in projected
 * because scheduled activities convert to spent as time passes, before the
 * period ends.
 */
export const computeBudgetSeries = ({
  budget,
  levels,
  overrides,
  adjustments,
  activities,
  from,
  to,
}: ComputeBudgetSeriesArgs): BudgetPeriodRow[] => {
  const { period } = budget;
  const budgetStart = startOfBudgetPeriod(budget.startDate, period);
  const firstRangePeriod = startOfBudgetPeriod(maxDate(from, budget.startDate), period);
  const lastRangePeriod = startOfBudgetPeriod(
    budget.endDate ? minDate(to, budget.endDate) : to,
    period,
  );
  if (firstRangePeriod > lastRangePeriod) return [];

  // Periods earlier than the range are needed to compute carried-over
  // balances: the whole history for unbounded windows, otherwise the
  // window's lookback.
  const lookback = budget.carryoverWindow === null ? null : budget.carryoverWindow - 1;
  const seriesStart =
    lookback === null
      ? budgetStart
      : maxDate(budgetStart, addBudgetPeriods(firstRangePeriod, period, -lookback));

  const periodStarts = budgetPeriodsBetween(seriesStart, lastRangePeriod, period);

  // Bucket activities and adjustments by period.
  const activitiesByPeriod = new Map<number, BudgetActivity[]>();
  for (const activity of activities) {
    if (budget.target.category !== null && activity.category !== budget.target.category) {
      continue;
    }
    const key = startOfBudgetPeriod(activity.date, period).getTime();
    const bucket = activitiesByPeriod.get(key) ?? [];
    bucket.push(activity);
    activitiesByPeriod.set(key, bucket);
  }
  const adjustmentsByPeriod = new Map<number, number>();
  for (const adjustment of adjustments) {
    const key = startOfBudgetPeriod(adjustment.date, period).getTime();
    adjustmentsByPeriod.set(key, (adjustmentsByPeriod.get(key) ?? 0) + adjustment.delta);
  }

  const bases = new Map<number, PeriodBase>();
  for (const periodStart of periodStarts) {
    const key = periodStart.getTime();
    const periodEnd = budgetPeriodEnd(periodStart, period);
    let spent = 0;
    let planned = 0;
    for (const activity of activitiesByPeriod.get(key) ?? []) {
      if (activity.date < periodStart || activity.date >= periodEnd) continue;
      const amount = activity.amounts[budget.target.type];
      if (activity.status === "scheduled") {
        planned += amount;
      } else {
        spent += amount;
      }
    }
    bases.set(key, {
      periodStart,
      allowance: resolveAllowance(periodStart, period, levels, overrides),
      spent,
      planned,
      adjustments: adjustmentsByPeriod.get(key) ?? 0,
    });
  }

  const rows: BudgetPeriodRow[] = [];
  for (const periodStart of budgetPeriodsBetween(firstRangePeriod, lastRangePeriod, period)) {
    const key = periodStart.getTime();
    const base = bases.get(key);
    if (!base) continue;

    const windowStart =
      lookback === null
        ? seriesStart
        : maxDate(seriesStart, addBudgetPeriods(periodStart, period, -lookback));

    let carriedOver = 0;
    let plannedInWindow = 0;
    for (const q of periodStarts) {
      if (q < windowStart || q >= periodStart) continue;
      const qb = bases.get(q.getTime());
      if (!qb) continue;
      carriedOver += qb.allowance - qb.spent + qb.adjustments;
      plannedInWindow += qb.planned;
    }

    const remaining = carriedOver + base.allowance - base.spent + base.adjustments;
    rows.push({
      periodStart,
      periodEnd: budgetPeriodEnd(periodStart, period),
      allowance: _.round(base.allowance, 2),
      spent: _.round(base.spent, 2),
      planned: _.round(base.planned, 2),
      adjustments: _.round(base.adjustments, 2),
      carriedOver: _.round(carriedOver, 2),
      remaining: _.round(remaining, 2),
      projected: _.round(remaining - plannedInWindow - base.planned, 2),
    });
  }

  return rows;
};
