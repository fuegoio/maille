import type { ActivityCategory } from "@maille/core/activities";

import { ActivityType } from "@maille/core/activities";
import { Link } from "@tanstack/react-router";
import { addDays, eachDayOfInterval, startOfDay, subDays } from "date-fns";
import { ArrowRight, Plus, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { CreateSubcategoryDialog } from "@/components/categories/create-subcategory-dialog";
import { EntityIcon } from "@/components/shared/entity-icon";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  useChartAnimation,
  type ChartConfig,
} from "@/components/ui/chart";
import { RollingAmount } from "@/components/ui/rolling-amount";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { getActivityTypeShadeColor } from "@/lib/activity-progress-color";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_TYPES_COLOR,
  ACTIVITY_TYPES_NAME,
  useActivities,
} from "@/stores/activities";
import { useAuth } from "@/stores/auth";

interface CategorySummaryProps {
  category: ActivityCategory;
}

export function CategorySummary({ category }: CategorySummaryProps) {
  const currencyFormatter = useCurrencyFormatter();
  const chartAnimation = useChartAnimation();
  const user = useAuth((state) => state.user!);
  const activities = useActivities((state) => state.activities);
  const subcategories = useActivities((state) => state.activitySubcategories);

  const categoryActivities = useMemo(
    () => activities.filter((a) => a.category === category.id),
    [activities, category.id],
  );

  const today = startOfDay(new Date());
  const thirtyDaysAgo = subDays(today, 29);

  // The category's balance: revenue counted as plus, expense as minus,
  // investment and neutral stay out, mirroring the accounts and funds
  // summaries.
  const getBalanceAtDate = (date: Date) =>
    categoryActivities
      .filter((a) => a.date >= user.startingDate)
      .filter((a) => startOfDay(a.date) <= date)
      .reduce(
        (acc, a) =>
          acc +
          a.amounts[ActivityType.REVENUE] -
          a.amounts[ActivityType.EXPENSE],
        0,
      );

  const balance = getBalanceAtDate(today);
  const balancePrev = getBalanceAtDate(thirtyDaysAgo);

  // The chart's first day is its baseline: its flows sit in the starting
  // point, not in the movement the line shows. In / Out start after it.
  const flowsStart = addDays(thirtyDaysAgo, 1);
  const last30 = categoryActivities.filter(
    (a) => startOfDay(a.date) >= flowsStart,
  );
  const last30In = last30.reduce(
    (acc, a) => acc + a.amounts[ActivityType.REVENUE],
    0,
  );
  const last30Out = Math.abs(
    last30.reduce((acc, a) => acc + a.amounts[ActivityType.EXPENSE], 0),
  );

  const days = useMemo(
    () =>
      eachDayOfInterval({
        start: thirtyDaysAgo,
        end: today,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const chartData = useMemo(
    () =>
      days.map((date) => ({
        date: date.toISOString(),
        balance: getBalanceAtDate(startOfDay(date)),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, categoryActivities],
  );

  const chartConfig = {
    views: { label: "Balance" },
    balance: {
      label: "Balance",
      color: "var(--color-foreground)",
    },
  } satisfies ChartConfig;

  const categorySubcategories = useMemo(
    () =>
      subcategories
        .filter((sc) => sc.category === category.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [subcategories, category.id],
  );

  const subcategoryTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    categorySubcategories.forEach((sc) => {
      totals[sc.id] = activities
        .filter((a) => a.subcategory === sc.id)
        .reduce(
          (acc, a) =>
            acc +
            a.amounts[ActivityType.REVENUE] -
            a.amounts[ActivityType.EXPENSE],
          0,
        );
    });
    return totals;
  }, [activities, categorySubcategories]);

  // The breakdown by activity type mirrors the project and month summaries:
  // one block per type with its total, and a stacked bar splitting that
  // total by subcategory. Amounts not attached to one of the category's
  // subcategories form their own neutral segment so the bar stays whole.
  const subcategoryIds = useMemo(
    () => new Set(categorySubcategories.map((sc) => sc.id)),
    [categorySubcategories],
  );

  const typeBreakdown = useMemo(
    () =>
      (
        [
          ActivityType.REVENUE,
          ActivityType.EXPENSE,
          ActivityType.INVESTMENT,
          ActivityType.ASSET,
          ActivityType.NEUTRAL,
        ] as const
      ).map((type) => {
        const typeActivities = categoryActivities.filter((a) =>
          a.types.includes(type),
        );
        const total = typeActivities.reduce(
          (acc, a) => acc + a.amounts[type],
          0,
        );

        const segments = categorySubcategories
          .map((sc) => ({
            id: sc.id,
            name: sc.name,
            value: typeActivities
              .filter((a) => a.subcategory === sc.id)
              .reduce((acc, a) => acc + a.amounts[type], 0),
          }))
          .filter((segment) => segment.value !== 0);

        const unassigned = typeActivities
          .filter(
            (a) => a.subcategory === null || !subcategoryIds.has(a.subcategory),
          )
          .reduce((acc, a) => acc + a.amounts[type], 0);

        return { type, total, segments, unassigned };
      }),
    [categoryActivities, categorySubcategories, subcategoryIds],
  );

  return (
    <div>
      {/* KPIs + chart */}
      <div className="w-full border-b">
        <div className="p-6">
          <div className="flex items-center gap-3">
            <div className="font-serif text-xl leading-none font-normal tracking-[-0.01em]">
              Balance
            </div>
            <div className="flex-1" />
            <span className="font-mono text-muted-foreground">
              <RollingAmount value={balancePrev} />
            </span>
            <ArrowRight className="size-4 text-muted-foreground" />
            <span className="font-mono">
              <RollingAmount value={balance} />
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2 text-sm">
            <TrendingUp className="size-3" />
            <div className="font-medium">In</div>
            <div className="flex-1" />
            <span className="flex items-center gap-1 font-mono font-medium">
              <RollingAmount value={last30In} />
            </span>
          </div>

          <div className="mt-2 flex items-center gap-2 text-sm">
            <TrendingDown className="size-3" />
            <div className="font-medium">Out</div>
            <div className="flex-1" />
            <span className="flex items-center gap-1 font-mono font-medium">
              <RollingAmount value={last30Out} />
            </span>
          </div>
        </div>

        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-[180px] w-full border-t p-3"
        >
          <LineChart
            accessibilityLayer
            data={chartData}
            margin={{ left: 12, right: 12 }}
          >
            <CartesianGrid vertical strokeDasharray="2 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={4}
              minTickGap={20}
              tickFormatter={(value) => {
                const date = new Date(value);
                return date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                });
              }}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  className="w-auto whitespace-nowrap"
                  nameKey="views"
                  formatter={(value) =>
                    currencyFormatter.format(value as number)
                  }
                  labelFormatter={(value) =>
                    new Date(value).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  }
                />
              }
            />
            <YAxis domain={["auto", "auto"]} hide />
            <Line
              type="stepAfter"
              dataKey="balance"
              stroke="var(--color-balance)"
              strokeWidth={1.5}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
              {...chartAnimation}
            />
          </LineChart>
        </ChartContainer>
      </div>

      {/* Subcategories */}
      <div className="w-full border-b px-3 py-4">
        <div className="mb-1 flex h-10 items-center justify-between rounded px-3">
          <span className="font-medium">Subcategories</span>
          <CreateSubcategoryDialog categoryId={category.id}>
            <Button variant="ghost" size="icon">
              <Plus />
            </Button>
          </CreateSubcategoryDialog>
        </div>

        {categorySubcategories.length === 0 && (
          <div className="px-3 py-3 text-sm text-muted-foreground">
            No subcategories yet
          </div>
        )}

        {categorySubcategories.map((sc) => (
          <Link
            key={sc.id}
            to="/categories/$id/subcategories/$subcategoryId"
            params={{ id: category.id, subcategoryId: sc.id }}
            className="group flex h-9 items-center rounded px-3 transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <EntityIcon value={sc.emoji} color={sc.color} />
              <span>{sc.name}</span>
            </div>
            <div className="flex-1" />
            <span className="pr-2 font-mono text-sm whitespace-nowrap">
              {currencyFormatter.format(subcategoryTotals[sc.id] ?? 0)}
            </span>
          </Link>
        ))}
      </div>

      {/* Breakdown by activity type */}
      <div className="w-full px-3 py-4">
        <div className="mb-1 flex h-10 items-center rounded px-3">
          <span className="font-medium">By activity type</span>
        </div>

        {typeBreakdown.map(({ type, total, segments, unassigned }) => (
          <div key={type}>
            <div className="flex h-9 items-center justify-between rounded px-3">
              <div className="flex items-center">
                <div
                  className={cn(
                    "mr-2 size-3 shrink-0 rounded-full",
                    ACTIVITY_TYPES_COLOR[type],
                  )}
                />
                <span className="text-sm font-medium">
                  {ACTIVITY_TYPES_NAME[type]}
                </span>
              </div>
              <div className="text-right font-mono text-sm font-medium whitespace-nowrap tabular-nums">
                {currencyFormatter.format(total)}
              </div>
            </div>

            {total !== 0 && (
              <div className="mt-1 mb-2 px-2">
                <div className="flex h-2 w-full items-center overflow-hidden rounded-md bg-muted transition-all hover:h-4">
                  {segments.map((segment, index) => {
                    const percentage = (segment.value / total) * 100;
                    const color = getActivityTypeShadeColor(
                      type,
                      index,
                      segments.length,
                    );

                    return (
                      <Tooltip key={segment.id}>
                        <TooltipTrigger asChild>
                          <div
                            className="h-full transition-all hover:opacity-50"
                            style={{
                              background: color.toString(),
                              width: `${percentage}%`,
                            }}
                          />
                        </TooltipTrigger>
                        <TooltipContent>
                          {segment.name} ({Math.round(percentage * 100) / 100}%)
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}

                  {unassigned !== 0 && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div
                          className="h-full bg-muted-foreground/40 transition-all hover:opacity-50"
                          style={{ width: `${(unassigned / total) * 100}%` }}
                        />
                      </TooltipTrigger>
                      <TooltipContent>
                        No subcategory (
                        {Math.round((unassigned / total) * 10000) / 100}%)
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
