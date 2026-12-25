import { ActivityType } from "@maille/core/activities";

import type { ActivitiesFilters } from "@/types/activities";

import { MonthBudgetRing } from "@/components/budgets/month-budget-ring";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { getActivityTypeShadeColor } from "@/lib/activity-progress-color";
import { cn } from "@/lib/utils";
import {
  getActivityCategoryTotalForMonth,
  getActivityTypeTotalForMonth,
} from "@/logic/activities";
import {
  getMonthSummaryCategories,
  useBudgetActivities,
} from "@/logic/budgets";
import {
  ACTIVITY_TYPES_COLOR,
  ACTIVITY_TYPES_NAME,
  useActivities,
} from "@/stores/activities";
import { useBudgets } from "@/stores/budgets";

import { MonthActivityCategoryLine } from "./month-activity-category-line";

interface MonthActivitiesSummaryProps {
  monthDate: Date;
  activitiesFilters: ActivitiesFilters;
  onActivitiesFiltersChange(filters: ActivitiesFilters): void;
}

export function MonthActivitiesSummary({
  monthDate,
  activitiesFilters,
  onActivitiesFiltersChange,
}: MonthActivitiesSummaryProps) {
  const categories = useActivities((state) => state.activityCategories);
  const activities = useActivities((state) => state.activities);
  const budgets = useBudgets((state) => state.budgets);
  const budgetActivities = useBudgetActivities();
  const currencyFormatter = useCurrencyFormatter();

  // Types are derived from the accounts, not a property of categories, so a
  // category joins a type's section whenever one of its activities carries
  // that type — the same category can appear under several types. A category
  // watched by a month budget joins too, even before anything is spent.
  const getCategories = (activityType: ActivityType) =>
    getMonthSummaryCategories(
      categories,
      activities,
      budgets,
      budgetActivities,
      monthDate,
      activityType,
    );

  const getTypeTotal = (activityType: ActivityType) =>
    getActivityTypeTotalForMonth({
      monthDate,
      activityType,
      activities,
    });

  const activityTypes = [
    ActivityType.REVENUE,
    ActivityType.EXPENSE,
    ActivityType.INVESTMENT,
    ActivityType.ASSET,
    ActivityType.NEUTRAL,
  ].map((type) => ({ type, value: getTypeTotal(type) }));

  return (
    <div>
      {activityTypes.map((activityType) => {
        const typeCategories = getCategories(activityType.type);

        return (
          <div key={activityType.type} className="w-full border-b px-3 py-4">
            <div
              className={cn(
                "group flex h-9 cursor-pointer items-center justify-between rounded px-3 transition-colors",
                {
                  "bg-muted":
                    activitiesFilters.activityType === activityType.type,
                  "hover:bg-muted/50":
                    activitiesFilters.activityType !== activityType.type,
                },
              )}
              onClick={() => {
                onActivitiesFiltersChange({
                  ...activitiesFilters,
                  activityType:
                    activitiesFilters.activityType === activityType.type
                      ? undefined
                      : activityType.type,
                });
              }}
            >
              <div className="flex items-center">
                <div
                  className={cn(
                    "mr-2 size-3 shrink-0 rounded-full",
                    ACTIVITY_TYPES_COLOR[activityType.type],
                  )}
                />
                <span className="text-sm font-medium">
                  {ACTIVITY_TYPES_NAME[activityType.type]}
                </span>
              </div>

              <div className="flex items-center">
                <MonthBudgetRing
                  monthDate={monthDate}
                  type={activityType.type}
                  category={null}
                />
                <div
                  className={cn("mr-4 text-sm text-muted-foreground", {
                    "hidden group-hover:block":
                      activitiesFilters.activityType !== activityType.type,
                  })}
                >
                  {activitiesFilters.activityType === activityType.type
                    ? "Clear filter"
                    : "Filter"}
                </div>

                <div className="text-right font-mono text-sm font-medium whitespace-nowrap tabular-nums">
                  {currencyFormatter.format(activityType.value)}
                </div>
              </div>
            </div>

            {activityType.value !== 0 && (
              <div className="mt-1 mb-2 px-2">
                <div className="flex h-2 w-full items-center overflow-hidden rounded-md bg-muted transition-all hover:h-4">
                  {typeCategories.map((category, index) => {
                    const categoryValue = getActivityCategoryTotalForMonth({
                      monthDate,
                      categoryId: category.id,
                      activityType: activityType.type,
                      activities,
                    });
                    const percentage =
                      (categoryValue / activityType.value) * 100;
                    const color = getActivityTypeShadeColor(
                      activityType.type,
                      index,
                      typeCategories.length,
                    );

                    return (
                      <Tooltip key={category.id}>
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
                          {category.name} ({Math.round(percentage * 100) / 100}
                          %)
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            )}

            {typeCategories.map((category) => (
              <MonthActivityCategoryLine
                key={category.id}
                monthDate={monthDate}
                category={category}
                activityType={activityType.type}
                activitiesFilters={activitiesFilters}
                onActivitiesFiltersChange={onActivitiesFiltersChange}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
