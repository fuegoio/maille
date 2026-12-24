import { ActivityType } from "@maille/core/activities";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { Calendar, CalendarCheck, CalendarClock } from "lucide-react";
import { useMemo } from "react";

import { ledgerRowClassName } from "@/components/shared/ledger-table";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { cn } from "@/lib/utils";
import { getBalanceForMonth } from "@/logic/accounts";
import { getActivityTypeTotalForMonth } from "@/logic/activities";
import { useAccounts } from "@/stores/accounts";
import { useActivities, ACTIVITY_TYPES_COLOR } from "@/stores/activities";
import { useAuth } from "@/stores/auth";

export function MonthsTable() {
  const accounts = useAccounts((state) => state.accounts);
  const activities = useActivities((state) => state.activities);
  const user = useAuth((state) => state.user!);
  const currencyFormatter = useCurrencyFormatter();

  const today = new Date();

  // Generate months from user start date to 12 months in the future
  const months = useMemo(() => {
    const months = [];
    // An unset starting date bounds nothing below: list from the earliest
    // activity month, or the current month when the ledger is still empty.
    const earliestActivity = activities.reduce<Date | null>(
      (earliest, activity) =>
        earliest === null || activity.date < earliest
          ? activity.date
          : earliest,
      null,
    );
    const startDate = user.startingDate
      ? new Date(user.startingDate)
      : (earliestActivity ?? new Date());
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 12); // 12 months in the future

    // Start from the beginning of the user start month
    let currentMonth = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      1,
    );

    // Go month by month until we reach the end date
    while (currentMonth <= endDate) {
      months.push(new Date(currentMonth));
      currentMonth = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() + 1,
        1,
      );
    }

    return months;
  }, [user.startingDate, activities]);

  const periodFormatter = (
    date: Date,
    monthStyle: "long" | "short" = "long",
  ): string => {
    return date.toLocaleString("default", {
      month: monthStyle,
      year: "numeric",
    });
  };

  return (
    <div className="h-full w-full">
      {months.length > 0 ? (
        <div className="flex-1 overflow-y-auto">
          {months.map((monthDate) => {
            const balance = getBalanceForMonth({
              monthDate,
              startingDate: user.startingDate,
              activities,
              accounts,
            });
            const revenue = getActivityTypeTotalForMonth({
              monthDate,
              activityType: ActivityType.REVENUE,
              activities,
            });
            const expense = getActivityTypeTotalForMonth({
              monthDate,
              activityType: ActivityType.EXPENSE,
              activities,
            });
            const investment = getActivityTypeTotalForMonth({
              monthDate,
              activityType: ActivityType.INVESTMENT,
              activities,
            });
            const asset = getActivityTypeTotalForMonth({
              monthDate,
              activityType: ActivityType.ASSET,
              activities,
            });

            return (
              <Link
                key={`${monthDate.getMonth()}-${monthDate.getFullYear()}`}
                to="/months/$month"
                params={{
                  month: format(monthDate, "MM-yyyy"),
                }}
                className={cn(
                  ledgerRowClassName,
                  "flex h-12 shrink-0 items-center gap-2 border-b px-4 sm:px-6",
                )}
              >
                {monthDate <
                  new Date(today.getFullYear(), today.getMonth(), 1) && (
                  <CalendarCheck className="size-4 text-muted-foreground" />
                )}
                {monthDate > today && (
                  <CalendarClock className="size-4 text-muted-foreground" />
                )}
                {monthDate.getMonth() === today.getMonth() &&
                  monthDate.getFullYear() === today.getFullYear() && (
                    <Calendar className="size-4 text-primary" />
                  )}

                <div
                  className={cn(
                    "min-w-0 truncate text-sm font-medium",
                    monthDate > today && "text-muted-foreground",
                  )}
                >
                  <span className="md:hidden">
                    {periodFormatter(monthDate, "short")}
                  </span>
                  <span className="hidden md:inline">
                    {periodFormatter(monthDate)}
                  </span>
                </div>
                <div className="flex-1" />

                {/* Balance */}
                <div className="mr-4 flex w-32 items-center pl-4 text-right font-mono text-sm">
                  <div className="mr-3 size-2.5 shrink-0 rounded-sm bg-muted-foreground/40" />
                  <div className="flex-1 whitespace-nowrap">
                    {currencyFormatter.format(balance)}
                  </div>
                </div>

                {/* Revenue */}
                <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm md:flex">
                  <div
                    className={cn(
                      "mr-3 size-2.5 shrink-0 rounded-full",
                      ACTIVITY_TYPES_COLOR[ActivityType.REVENUE],
                    )}
                  />
                  <div className="flex-1 whitespace-nowrap">
                    {currencyFormatter.format(revenue)}
                  </div>
                </div>

                {/* Investment */}
                <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm md:flex">
                  <div
                    className={cn(
                      "mr-3 size-2.5 shrink-0 rounded-full",
                      ACTIVITY_TYPES_COLOR[ActivityType.INVESTMENT],
                    )}
                  />
                  <div className="flex-1 whitespace-nowrap">
                    {currencyFormatter.format(investment)}
                  </div>
                </div>

                {/* Asset */}
                <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm md:flex">
                  <div
                    className={cn(
                      "mr-3 size-2.5 shrink-0 rounded-full",
                      ACTIVITY_TYPES_COLOR[ActivityType.ASSET],
                    )}
                  />
                  <div className="flex-1 whitespace-nowrap">
                    {currencyFormatter.format(asset)}
                  </div>
                </div>

                {/* Expense */}
                <div className="hidden w-32 items-center pl-4 text-right font-mono text-sm md:flex">
                  <div
                    className={cn(
                      "mr-3 size-2.5 shrink-0 rounded-full",
                      ACTIVITY_TYPES_COLOR[ActivityType.EXPENSE],
                    )}
                  />
                  <div className="flex-1 whitespace-nowrap">
                    {currencyFormatter.format(expense)}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center overflow-hidden">
          <div className="text-sm text-muted-foreground">
            No user data available.
          </div>
        </div>
      )}
    </div>
  );
}
