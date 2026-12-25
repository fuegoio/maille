import { createFileRoute, notFound } from "@tanstack/react-router";
import { Settings } from "lucide-react";

import { BudgetAdjustments } from "@/components/budgets/budget-adjustments";
import { BudgetLevels } from "@/components/budgets/budget-levels";
import { BudgetRing } from "@/components/budgets/budget-ring";
import { BudgetSettingsDialog } from "@/components/budgets/budget-settings-dialog";
import { BudgetTimeline } from "@/components/budgets/budget-timeline";
import {
  PageBreadcrumbs,
  usePageBreadcrumbs,
} from "@/components/navigation/breadcrumbs";
import { DeletedRedirect } from "@/components/shared/deleted-redirect";
import { PageBar } from "@/components/shared/page-bars";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { cn } from "@/lib/utils";
import {
  BALANCE_TONE_CLASS,
  BUDGET_PERIOD_LABELS,
  BUDGET_TYPE_LABELS,
  computeCurrentRow,
  getBalanceTone,
  getBudgetLabel,
  getBudgetStatus,
  getUtilization,
  useBudgetActivities,
} from "@/logic/budgets";
import { useActivities } from "@/stores/activities";
import { useBudgets, type BudgetDetails } from "@/stores/budgets";

export const Route = createFileRoute("/_authenticated/budgets/$id")({
  component: BudgetPageRoute,
  loader: async ({ params }) => {
    const budget = useBudgets.getState().getBudgetById(params.id);
    if (!budget) {
      throw notFound();
    }
    return { budgetId: budget.id };
  },
});

function BudgetPageRoute() {
  const { budgetId } = Route.useLoaderData();
  const budget = useBudgets((state) => state.getBudgetById(budgetId));
  if (!budget) {
    return <DeletedRedirect target={{ to: "/budgets" }} />;
  }
  return <BudgetPage budget={budget} />;
}

function BudgetPage({ budget }: { budget: BudgetDetails }) {
  const categories = useActivities((state) => state.activityCategories);
  const budgetActivities = useBudgetActivities();
  const currencyFormatter = useCurrencyFormatter();

  const label = getBudgetLabel(budget, categories);
  const row = computeCurrentRow(budget, budgetActivities);
  const utilization = row ? getUtilization(row) : 0;
  const status = row ? getBudgetStatus(row, budget.target.type) : "ok";

  const breadcrumbs = usePageBreadcrumbs({
    contextual: false,
    routeKey: "/budgets/$id",
    entries: [
      { key: "budgets", label: "Budgets", target: { to: "/budgets" } },
      {
        key: `budget:${budget.id}`,
        label,
        target: { to: "/budgets/$id", params: { id: budget.id } },
      },
    ],
  });

  const category = categories.find((c) => c.id === budget.target.category);
  // The title already names the target (the category name, else the type
  // label), so the subtitle only adds the type when a category names it.
  const subtitle = [
    category ? BUDGET_TYPE_LABELS[budget.target.type] : null,
    BUDGET_PERIOD_LABELS[budget.period],
    budget.carryoverWindow === null
      ? "unspent rolls over indefinitely"
      : budget.carryoverWindow > 1
        ? `unspent rolls over ${budget.carryoverWindow} periods`
        : "unspent resets each period",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <SidebarInset className="min-w-0">
      <PageBar>
        <SidebarTrigger className="mr-1" />
        <PageBreadcrumbs entries={breadcrumbs} />
        <div className="flex-1" />
        <BudgetSettingsDialog budget={budget}>
          <Button variant="ghost" size="icon" aria-label="Budget settings">
            <Settings />
          </Button>
        </BudgetSettingsDialog>
      </PageBar>

      <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto p-6">
        <div className="flex items-center gap-4">
          {row && (
            <BudgetRing
              utilization={utilization}
              status={status}
              type={budget.target.type}
              size={32}
            />
          )}
          <div>
            <h1 className="text-lg font-medium">{label}</h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex-1" />
          {row && (
            <div className="flex items-center gap-6">
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Spent</div>
                <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                  {currencyFormatter.format(row.spent)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Remaining</div>
                <div
                  className={cn(
                    "font-mono text-sm font-medium whitespace-nowrap tabular-nums",
                    BALANCE_TONE_CLASS[getBalanceTone(row.remaining)],
                  )}
                >
                  {currencyFormatter.format(row.remaining)}
                </div>
              </div>
              <div className="w-px self-stretch bg-border" />
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Planned</div>
                <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                  {currencyFormatter.format(row.planned)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Projected</div>
                <div
                  className={cn(
                    "font-mono text-sm whitespace-nowrap tabular-nums",
                    BALANCE_TONE_CLASS[getBalanceTone(row.projected)],
                  )}
                >
                  {currencyFormatter.format(row.projected)}
                </div>
              </div>
            </div>
          )}
        </div>

        <BudgetLevels budget={budget} />
        <BudgetTimeline budget={budget} />
        {budget.carryoverWindow !== 1 && <BudgetAdjustments budget={budget} />}
      </div>
    </SidebarInset>
  );
}
