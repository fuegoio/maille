import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useMemo } from "react";

import { BudgetRing } from "@/components/budgets/budget-ring";
import { CreateBudgetDialog } from "@/components/budgets/create-budget-dialog";
import { ledgerRowClassName } from "@/components/shared/ledger-table";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { BudgetIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import {
  BUDGET_PERIOD_LABELS,
  SPENT_TONE_CLASS,
  computeCurrentRow,
  getBudgetLabel,
  getBudgetStatus,
  getSpentTone,
  getUtilization,
  useBudgetActivities,
} from "@/logic/budgets";
import { useActivities } from "@/stores/activities";
import { useBudgets } from "@/stores/budgets";

export function BudgetsTable() {
  const budgets = useBudgets((state) => state.budgets);
  const categories = useActivities((state) => state.activityCategories);
  const budgetActivities = useBudgetActivities();
  const currencyFormatter = useCurrencyFormatter();

  const rows = useMemo(() => {
    const now = new Date();
    return [...budgets]
      .sort((a, b) =>
        getBudgetLabel(a, categories).localeCompare(
          getBudgetLabel(b, categories),
        ),
      )
      .map((budget) => ({
        budget,
        row: computeCurrentRow(budget, budgetActivities, now),
      }));
  }, [budgets, categories, budgetActivities]);

  if (rows.length === 0) {
    return (
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BudgetIcon />
          </EmptyMedia>
          <EmptyTitle>No budgets yet</EmptyTitle>
          <EmptyDescription>
            Budgets watch an activity type, optionally filtered by category, and
            derive their progress from your activities.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <CreateBudgetDialog>
            <Button>
              <Plus /> New budget
            </Button>
          </CreateBudgetDialog>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {rows.map(({ budget, row }) => {
        const label = getBudgetLabel(budget, categories);
        const utilization = row ? getUtilization(row) : 0;
        const status = row ? getBudgetStatus(row, budget.target.type) : "ok";

        return (
          <Link
            key={budget.id}
            to="/budgets/$id"
            params={{ id: budget.id }}
            className={cn(
              ledgerRowClassName,
              "group flex h-12 w-full items-center border-b px-4 sm:px-6",
            )}
          >
            <div className="flex items-center gap-2">
              {row && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="flex items-center">
                      <BudgetRing
                        utilization={utilization}
                        status={status}
                        type={budget.target.type}
                      />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {Math.round(utilization * 100)}% used ·{" "}
                    {currencyFormatter.format(row.spent)} spent ·{" "}
                    {currencyFormatter.format(
                      row.allowance + row.carriedOver + row.adjustments,
                    )}{" "}
                    available
                  </TooltipContent>
                </Tooltip>
              )}
              <div className="text-sm font-medium whitespace-nowrap">
                {label}
              </div>
              <div className="text-xs text-muted-foreground">
                {BUDGET_PERIOD_LABELS[budget.period]}
                {budget.carryoverWindow === null
                  ? " · rolls over"
                  : budget.carryoverWindow > 1
                    ? ` · ${budget.carryoverWindow}-period window`
                    : ""}
              </div>
            </div>

            <div className="flex-1" />

            {row && (
              <>
                <div className="hidden w-32 text-right font-mono text-sm whitespace-nowrap text-muted-foreground tabular-nums sm:block">
                  {currencyFormatter.format(
                    row.allowance + row.carriedOver + row.adjustments,
                  )}
                </div>
                <div
                  className={cn(
                    "hidden w-32 text-right font-mono text-sm whitespace-nowrap tabular-nums lg:block",
                    SPENT_TONE_CLASS[getSpentTone(row, budget.target.type)],
                  )}
                >
                  {currencyFormatter.format(row.spent)}
                </div>
                <div
                  className={cn(
                    "w-32 text-right font-mono text-sm font-medium whitespace-nowrap tabular-nums",
                    status === "over" && "text-destructive",
                  )}
                >
                  {currencyFormatter.format(row.remaining)}
                </div>
              </>
            )}
          </Link>
        );
      })}
    </div>
  );
}
