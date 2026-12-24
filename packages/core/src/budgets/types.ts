import type { ActivityStatus, ActivityType } from "../activities/types";

/** The temporality of a budget's periods. Weeks are ISO weeks (Monday). */
export type BudgetPeriod = "day" | "week" | "month" | "year";

export const BUDGET_PERIODS: BudgetPeriod[] = ["day", "week", "month", "year"];

/**
 * What a budget watches. The type is always required — it is also the
 * measure: actuals are the attributed per-type amounts of matching
 * activities. The category is an optional filter (null = the whole type).
 */
export type BudgetTarget = {
  type: ActivityType;
  category: string | null;
};

/**
 * A budget definition. It never books into the ledger: everything it
 * displays derives from activities plus this configuration. It has no name
 * of its own — its display label is the target's category name, else the
 * activity type label.
 */
export type Budget = {
  id: string;
  target: BudgetTarget;
  period: BudgetPeriod;
  /**
   * How unspent allowance carries between periods, expressed as a window
   * size in periods: 1 = reset every period, N = rolling window of the
   * trailing N periods, null = carry over indefinitely (sinking fund).
   */
  carryoverWindow: number | null;
  startDate: Date;
  endDate: Date | null;
};

/**
 * An effective-dated amount step. A level applies to every period whose
 * start is on or after the start of the period containing effectiveFrom:
 * picking a mid-period date changes the whole containing period. The amount
 * in force for a period is the latest such level; future-dated levels are
 * scheduled changes.
 */
export type BudgetLevel = {
  id: string;
  budget: string;
  amount: number;
  effectiveFrom: Date;
};

/**
 * A one-off amount for a single period (identified by its start). It wins
 * over levels for that period only; removing it resets the period to the
 * scheduled level.
 */
export type BudgetOverride = {
  id: string;
  budget: string;
  periodStart: Date;
  amount: number;
};

/**
 * A manual balance correction on a rolling budget, stored as a delta so it
 * behaves correctly inside sliding windows. "Set the balance to X" is a UI
 * convenience that computes the delta at the chosen date.
 */
export type BudgetAdjustment = {
  id: string;
  budget: string;
  date: Date;
  delta: number;
  note: string | null;
};

/** An activity as consumed by budget computation. */
export type BudgetActivity = {
  date: Date;
  category: string | null;
  status: ActivityStatus;
  /** The activity's per-type amounts, attributed to the budget's owner. */
  amounts: Record<ActivityType, number>;
};

/** One period of a budget's timeline. */
export type BudgetPeriodRow = {
  periodStart: Date;
  periodEnd: Date;
  /** The resolved allowance: override if any, else the level in force. */
  allowance: number;
  /** Matching completed/incomplete activity amounts in the period. */
  spent: number;
  /** Matching scheduled activity amounts in the period. */
  planned: number;
  /** Manual corrections dated in the period. */
  adjustments: number;
  /**
   * The balance brought in from earlier periods of the window (0 when the
   * budget resets every period).
   */
  carriedOver: number;
  /** carriedOver + allowance + adjustments − spent. */
  remaining: number;
  /** remaining − planned: what is left once scheduled activities land. */
  projected: number;
};
