import type { BudgetOverride } from "@maille/core/budgets";

import { addBudgetPeriods, startOfBudgetPeriod } from "@maille/core/budgets";
import { Link } from "@tanstack/react-router";
import {
  Calendar,
  CalendarCheck,
  CalendarClock,
  Pencil,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import type { BudgetDetails } from "@/stores/budgets";

import { AmountInput } from "@/components/ui/amount-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { getGraphQLDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
  BALANCE_TONE_CLASS,
  BUDGET_PERIOD_NOUNS,
  computeRows,
  formatPeriodStart,
  getBalanceTone,
  useBudgetActivities,
} from "@/logic/budgets";
import {
  removeBudgetOverrideMutation,
  setBudgetOverrideMutation,
} from "@/mutations/budgets";
import { useSync } from "@/stores/sync";

interface BudgetTimelineProps {
  budget: BudgetDetails;
}

/**
 * The budget's period timeline: actuals for past and current periods,
 * projections for future ones. Each period can carry a one-off override.
 * The columns split into two groups separated by a vertical rule:
 * actuals (allowance, spent, carried, remaining) then the projection
 * (planned, projected).
 */
export function BudgetTimeline({ budget }: BudgetTimelineProps) {
  const mutate = useSync((state) => state.mutate);
  const budgetActivities = useBudgetActivities();
  const currencyFormatter = useCurrencyFormatter();
  const [overridePeriod, setOverridePeriod] = useState<Date | null>(null);
  const [overrideAmount, setOverrideAmount] = useState<number>(0);

  const rows = useMemo(() => {
    const now = new Date();
    const currentStart = startOfBudgetPeriod(now, budget.period);
    const from =
      budget.startDate > addBudgetPeriods(currentStart, budget.period, -6)
        ? budget.startDate
        : addBudgetPeriods(currentStart, budget.period, -6);
    const horizon = addBudgetPeriods(currentStart, budget.period, 6);
    const to =
      budget.endDate && budget.endDate < horizon ? budget.endDate : horizon;
    return computeRows(budget, budgetActivities, from, to);
  }, [budget, budgetActivities]);

  const now = new Date();
  const currentStart = startOfBudgetPeriod(now, budget.period);

  const openOverride = (periodStart: Date, allowance: number) => {
    setOverridePeriod(periodStart);
    setOverrideAmount(allowance);
  };

  const submitOverride = () => {
    if (!overridePeriod) return;
    const id = crypto.randomUUID();
    const previous =
      budget.overrides.find(
        (o) => o.periodStart.getTime() === overridePeriod.getTime(),
      ) ?? null;

    mutate({
      name: "setBudgetOverride",
      mutation: setBudgetOverrideMutation,
      variables: {
        id: previous?.id ?? id,
        budget: budget.id,
        periodStart: getGraphQLDate(overridePeriod),
        amount: overrideAmount,
      },
      rollbackData: { previous },
      events: [
        {
          type: "setBudgetOverride",
          payload: {
            id: previous?.id ?? id,
            budget: budget.id,
            periodStart: getGraphQLDate(overridePeriod),
            amount: overrideAmount,
          },
        },
      ],
    });

    setOverridePeriod(null);
  };

  const removeOverride = (override: BudgetOverride) => {
    mutate({
      name: "removeBudgetOverride",
      mutation: removeBudgetOverrideMutation,
      variables: { id: override.id },
      rollbackData: override,
      events: [{ type: "removeBudgetOverride", payload: { id: override.id } }],
    });
  };

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium">Timeline</h2>
      <div className="overflow-x-auto border-y">
        <div className="flex h-8 items-center gap-4 border-b bg-muted/35 px-2 text-xs font-medium text-muted-foreground">
          <div className="min-w-40 flex-1">
            {BUDGET_PERIOD_NOUNS[budget.period]}
          </div>
          <div className="w-24 text-right">Allowance</div>
          <div className="w-24 text-right">Spent</div>
          {budget.carryoverWindow !== 1 && (
            <div className="w-24 text-right">Carried</div>
          )}
          <div className="w-24 text-right">Remaining</div>
          <div className="mx-2 w-px shrink-0 self-stretch bg-border" />
          <div className="w-24 text-right">Planned</div>
          <div className="w-24 text-right">Projected</div>
          <div className="w-20" />
        </div>
        {rows.map((row) => {
          const isCurrent =
            row.periodStart.getTime() === currentStart.getTime();
          const isFuture = row.periodStart > currentStart;
          const isPast = row.periodStart < currentStart;
          const override = budget.overrides.find(
            (o) => o.periodStart.getTime() === row.periodStart.getTime(),
          );

          return (
            <div
              key={row.periodStart.toISOString()}
              className={cn(
                "group flex h-10 items-center gap-4 border-b px-2 last:border-b-0",
                isCurrent && "bg-muted/50",
                isFuture && "text-muted-foreground",
              )}
            >
              <div className="flex min-w-40 flex-1 items-center text-sm whitespace-nowrap">
                <Link
                  to="/months/$month"
                  params={{
                    month: `${row.periodStart.getMonth() + 1}-${row.periodStart.getFullYear()}`,
                  }}
                  className="flex items-center gap-1.5 underline-offset-2 hover:underline"
                >
                  {isPast && (
                    <CalendarCheck className="size-4 text-muted-foreground" />
                  )}
                  {isFuture && (
                    <CalendarClock className="size-4 text-muted-foreground" />
                  )}
                  {isCurrent && <Calendar className="size-4 text-primary" />}
                  {formatPeriodStart(row.periodStart, budget.period)}
                </Link>
                {isCurrent && (
                  <Badge variant="outline" className="ml-2">
                    Current
                  </Badge>
                )}
                {override && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    overridden
                  </span>
                )}
              </div>
              <div className="w-24 text-right font-mono text-sm whitespace-nowrap tabular-nums">
                {currencyFormatter.format(row.allowance)}
              </div>
              <div className="w-24 text-right font-mono text-sm whitespace-nowrap tabular-nums">
                {currencyFormatter.format(row.spent)}
              </div>
              {budget.carryoverWindow !== 1 && (
                <div className="w-24 text-right font-mono text-sm whitespace-nowrap tabular-nums">
                  {currencyFormatter.format(row.carriedOver)}
                </div>
              )}
              <div
                className={cn(
                  "w-24 text-right font-mono text-sm font-medium whitespace-nowrap tabular-nums",
                  // Future rows stay uniformly dimmed; only past and
                  // current periods carry the balance tone.
                  !isFuture &&
                    BALANCE_TONE_CLASS[getBalanceTone(row.remaining)],
                )}
              >
                {currencyFormatter.format(row.remaining)}
              </div>
              <div className="mx-2 w-px shrink-0 self-stretch bg-border" />
              <div className="w-24 text-right font-mono text-sm whitespace-nowrap tabular-nums">
                {currencyFormatter.format(row.planned)}
              </div>
              <div
                className={cn(
                  "w-24 text-right font-mono text-sm whitespace-nowrap tabular-nums",
                  !isFuture &&
                    BALANCE_TONE_CLASS[getBalanceTone(row.projected)],
                )}
              >
                {currencyFormatter.format(row.projected)}
              </div>
              <div className="flex w-20 justify-end">
                {override ? (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="opacity-0 group-hover:opacity-100"
                    onClick={() => removeOverride(override)}
                    aria-label="Remove override"
                  >
                    <Trash2 />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="opacity-0 group-hover:opacity-100"
                    onClick={() => openOverride(row.periodStart, row.allowance)}
                    aria-label="Override this period"
                  >
                    <Pencil />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog
        open={overridePeriod !== null}
        onOpenChange={(open) => !open && setOverridePeriod(null)}
      >
        <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>
              Override{" "}
              {overridePeriod
                ? formatPeriodStart(overridePeriod, budget.period)
                : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Field>
              <FieldLabel>Allowance for this period only</FieldLabel>
              <FieldContent>
                <AmountInput
                  value={overrideAmount}
                  onChange={(value) => setOverrideAmount(value ?? 0)}
                  mode="field"
                />
              </FieldContent>
            </Field>
            <p className="text-xs text-muted-foreground">
              Other periods keep their scheduled amounts. Removing the override
              resets this period to them.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={submitOverride}>Set override</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
