import type { ActivityType } from "@maille/core/activities";

import { Link } from "@tanstack/react-router";

import { BudgetRing } from "@/components/budgets/budget-ring";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import {
  getBudgetLabel,
  getBudgetStatus,
  getUtilization,
  useMonthBudgetRows,
} from "@/logic/budgets";
import { useActivities } from "@/stores/activities";

interface MonthBudgetRingProps {
  monthDate: Date;
  type: ActivityType;
  /** Null for a type header row, the category id for a category row. */
  category: string | null;
}

/**
 * The budget ring of a month summary row. Only month-based budgets produce
 * rings; when several match, the most constraining one is shown and the
 * tooltip lists them all. Hovering the row reveals the percentage, the
 * tooltip the exact amounts.
 */
export function MonthBudgetRing({
  monthDate,
  type,
  category,
}: MonthBudgetRingProps) {
  const entries = useMonthBudgetRows(monthDate, type, category);
  const categories = useActivities((state) => state.activityCategories);
  const currencyFormatter = useCurrencyFormatter();

  if (entries.length === 0) return null;

  const { budget, row } = entries[0];
  const utilization = getUtilization(row);
  const status = getBudgetStatus(row, type);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          to="/budgets/$id"
          params={{ id: budget.id }}
          onClick={(event) => event.stopPropagation()}
          className="flex items-center gap-1.5"
          aria-label={`Open budget ${getBudgetLabel(budget, categories)}`}
        >
          <BudgetRing utilization={utilization} status={status} type={type} />
          <span className="hidden font-mono text-xs text-muted-foreground group-hover:inline">
            {Math.round(utilization * 100)}%
          </span>
        </Link>
      </TooltipTrigger>
      <TooltipContent className="space-y-2">
        {entries.map((entry) => (
          <div key={entry.budget.id}>
            <div className="font-medium">
              {getBudgetLabel(entry.budget, categories)}
              {entries.length > 1 && entry === entries[0] ? " (shown)" : ""}
            </div>
            <div className="font-mono text-xs">
              {currencyFormatter.format(entry.row.spent)} spent ·{" "}
              {currencyFormatter.format(
                entry.row.allowance +
                  entry.row.carriedOver +
                  entry.row.adjustments,
              )}{" "}
              available
            </div>
            <div className="font-mono text-xs">
              {currencyFormatter.format(entry.row.remaining)} remaining
              {entry.row.planned > 0
                ? ` · ${currencyFormatter.format(entry.row.planned)} planned`
                : ""}
            </div>
          </div>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
