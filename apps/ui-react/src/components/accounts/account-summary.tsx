import { AccountType } from "@maille/core/accounts";
import { Link } from "@tanstack/react-router";
import {
  addDays,
  eachDayOfInterval,
  format,
  startOfDay,
  subDays,
} from "date-fns";
import {
  ArrowRight,
  ChevronRight,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  useChartAnimation,
  type ChartConfig,
} from "@/components/ui/chart";
import { RollingAmount } from "@/components/ui/rolling-amount";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { cn } from "@/lib/utils";
import { getAccountBalanceAtDate } from "@/logic/accounts";
import { getAssetsAccountEstimation } from "@/logic/assets";
import { getAccountSpreadAcrossFunds } from "@/logic/funds";
import { endOfToday, getAccountEstimation } from "@/logic/investments";
import { useAccounts } from "@/stores/accounts";
import { useActivities } from "@/stores/activities";
import { useAssets } from "@/stores/assets";
import { useAuth } from "@/stores/auth";
import { useFunds } from "@/stores/funds";
import { useInvestments } from "@/stores/investments";
import { useMovements } from "@/stores/movements";

interface AccountSummaryProps {
  accountId: string;
  /** The fund currently filtering the account's transactions; null is Untracked. */
  fundFilter?: string | null;
  /** Set the fund filtering the transactions; undefined clears, null is Untracked. */
  onFundFilter?: (fund: string | null | undefined) => void;
}

export function AccountSummary({
  accountId,
  fundFilter,
  onFundFilter,
}: AccountSummaryProps) {
  const currencyFormatter = useCurrencyFormatter();
  const chartAnimation = useChartAnimation();
  const account = useAccounts((state) => state.getAccountById(accountId));
  const accounts = useAccounts((state) => state.accounts);
  const activities = useActivities((state) => state.activities);
  const funds = useFunds((state) => state.funds);
  const fundAllocations = useFunds((state) => state.fundAllocations);
  const movements = useMovements((state) => state.movements);
  const user = useAuth((state) => state.user!);

  const today = startOfDay(new Date());
  const thirtyDaysAgo = subDays(today, 29);

  const getAccountTotal = ({
    date,
    flow,
    rangeStart,
  }: {
    date?: Date;
    flow?: "in" | "out";
    rangeStart?: Date;
  }) =>
    getAccountBalanceAtDate({
      accountId,
      date,
      flow,
      rangeStart,
      activities,
      accounts: account ? [account] : [],
      startingDate: user.startingDate,
    });

  // Balances and flows stop at today: future activities are previsions,
  // not money that has landed yet
  const balance = getAccountTotal({ date: today });
  const balancePrev = getAccountTotal({ date: thirtyDaysAgo });
  // The chart's first day is its baseline: its flows sit in the starting
  // point, not in the movement the line shows. In / Out start after it.
  const flowsStart = addDays(thirtyDaysAgo, 1);
  const last30In = getAccountTotal({
    flow: "in",
    rangeStart: flowsStart,
    date: today,
  });
  const last30Out = Math.abs(
    getAccountTotal({ flow: "out", rangeStart: flowsStart, date: today }),
  );
  // The prevision: where the balance lands once every future activity has
  // landed too
  const longTermBalance = getAccountTotal({});

  // The estimation reads the valuation layer next to the ledger's
  // balance: investment accounts hold priced positions, assets
  // accounts hold valued assets.
  const investments = useInvestments((state) => state.investments);
  const investmentPrices = useInvestments((state) => state.investmentPrices);
  const assetValuations = useAssets((state) => state.assetValuations);
  const assets = useAssets((state) => state.assets);
  const estimationAt = new Date(endOfToday());
  const estimation =
    account?.type === AccountType.INVESTMENT_ACCOUNT
      ? getAccountEstimation(
          investments,
          activities,
          investmentPrices,
          accountId,
          estimationAt,
        )
      : account?.type === AccountType.ASSETS
        ? getAssetsAccountEstimation(
            assets,
            assetValuations,
            accountId,
            estimationAt,
          )
        : null;
  const estimationDelta =
    estimation !== null ? estimation.value - balance : null;

  const getAccountCashBalanceAtDate = (date: Date): number => {
    if (!account?.movements) return 0;
    const accountMovements = movements.filter(
      (m) =>
        m.account === accountId &&
        new Date(m.date) <= date &&
        m.date >= user.startingDate,
    );
    return accountMovements.reduce(
      (acc, m) => acc + m.amount,
      account.startingCashBalance ?? 0,
    );
  };

  const cashBalance = getAccountCashBalanceAtDate(today);
  const cashBalancePrev = getAccountCashBalanceAtDate(thirtyDaysAgo);

  const days = useMemo(
    () => eachDayOfInterval({ start: thirtyDaysAgo, end: today }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const chartData = useMemo(
    () =>
      days.map((date) => ({
        date: date.toISOString(),
        balance: getAccountTotal({ date: startOfDay(date) }),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, activities, accountId],
  );

  // Where this account's balance sits across funds: the other question
  // positions answer. P&L accounts hold no fund money, so they skip it.
  const fundSpread = useMemo(() => {
    if (
      !account ||
      account.type === AccountType.EXPENSE ||
      account.type === AccountType.REVENUE
    )
      return [];
    const composition = getAccountSpreadAcrossFunds({
      accounts,
      activities,
      funds,
      fundAllocations,
      accountId,
      startingDate: user.startingDate,
      date: today,
    });
    return [...composition.entries()]
      .filter(([, amount]) => Math.abs(amount) >= 0.01)
      .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : 0))
      .map(([fundId, amount]) => ({
        fund:
          fundId === null ? null : (funds.find((f) => f.id === fundId) ?? null),
        amount,
      }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, accounts, activities, funds, fundAllocations, accountId, today]);

  const chartConfig = {
    views: { label: "Balance" },
    balance: {
      label: "Balance",
      color: "var(--color-foreground)",
    },
  } satisfies ChartConfig;

  return (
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

        {account?.movements && (
          <div className="mt-4 flex items-center text-xs text-muted-foreground">
            <div className="font-medium">Cash balance</div>
            <div className="flex-1" />
            <div className="flex items-center gap-2">
              {Math.abs(cashBalancePrev - cashBalance) >= 0.01 && (
                <>
                  <span className="font-mono">
                    <RollingAmount value={cashBalancePrev} />
                  </span>
                  <ArrowRight className="size-3" />
                </>
              )}
              <span className="font-mono">
                <RollingAmount value={cashBalance} />
              </span>
            </div>
          </div>
        )}

        <div
          className={cn(
            "flex items-center text-xs text-muted-foreground",
            account?.movements ? "mt-2" : "mt-4",
          )}
        >
          <div className="font-medium">Long-term balance</div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            {Math.abs(balance - longTermBalance) >= 0.01 && (
              <>
                <span className="font-mono">
                  <RollingAmount value={balance} />
                </span>
                <ArrowRight className="size-3" />
              </>
            )}
            <span className="font-mono">
              <RollingAmount value={longTermBalance} />
            </span>
          </div>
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
                formatter={(value) => currencyFormatter.format(value as number)}
                labelFormatter={(value) =>
                  new Date(value).toLocaleString("default", {
                    month: "long",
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

      {/* The estimation reads the valuation layer: priced positions
        or valued assets, next to the ledger's balance above. Its own
        bordered section, below the chart. */}
      {estimation && (
        <div className="border-t p-6">
          <div className="flex items-center gap-2 text-sm">
            <div className="font-medium">Estimation</div>
            <div className="flex-1" />
            <span className="flex items-center gap-1 font-mono font-medium">
              <RollingAmount value={estimation.value} />
            </span>
          </div>
          {estimationDelta !== null && (
            <div className="mt-1 text-right text-xs text-muted-foreground">
              <span
                className={cn(
                  "font-mono",
                  estimationDelta >= 0
                    ? "text-activity-revenue"
                    : "text-activity-expense",
                )}
              >
                {estimationDelta >= 0 ? "+" : ""}
                {currencyFormatter.format(estimationDelta)}
              </span>{" "}
              unrealized
              {Math.abs(balance) >= 0.01 && (
                <>
                  {" "}
                  ({estimationDelta >= 0 ? "+" : ""}
                  {Math.round((estimationDelta / balance) * 100)}%)
                </>
              )}
              {estimation.asOf &&
                ` · as of ${format(estimation.asOf, "dd MMM yyyy")}`}
              {estimation.valued < estimation.positions &&
                ` · ${estimation.valued} of ${estimation.positions} valued`}
            </div>
          )}
        </div>
      )}

      {fundSpread.some(({ fund }) => fund !== null) && (
        <div className="border-t p-6">
          <div className="text-xs font-medium text-muted-foreground">
            Across funds
          </div>
          <div className="-mx-3 mt-1">
            {fundSpread.map(({ fund, amount }) => {
              const active =
                fundFilter !== undefined && (fund?.id ?? null) === fundFilter;
              const selectFund = () =>
                onFundFilter?.(active ? undefined : (fund?.id ?? null));

              return (
                <div
                  key={fund?.id ?? "untracked"}
                  role="button"
                  tabIndex={0}
                  onClick={selectFund}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectFund();
                    }
                  }}
                  className={cn(
                    "group flex h-9 cursor-pointer items-center justify-between rounded px-3 text-sm transition-colors",
                    active ? "bg-muted" : "hover:bg-muted/50",
                  )}
                >
                  <div className="flex min-w-0 items-center">
                    <div
                      className="size-3 shrink-0 rounded-sm"
                      style={
                        fund
                          ? { backgroundColor: fund.color }
                          : {
                              backgroundColor:
                                "color-mix(in srgb, currentColor 40%, transparent)",
                            }
                      }
                    />
                    <div className="ml-2 truncate">
                      {fund ? fund.name : "Untracked"}
                    </div>
                  </div>

                  <div className="flex items-center">
                    <div
                      className={cn(
                        "mr-4 text-sm text-muted-foreground",
                        !active && "hidden group-hover:block",
                      )}
                    >
                      {active ? "Clear filter" : "Filter"}
                    </div>
                    <div className="font-mono text-sm whitespace-nowrap">
                      {currencyFormatter.format(amount)}
                    </div>
                    <Link
                      to={fund ? "/funds/$id" : "/funds/untracked"}
                      params={fund ? { id: fund.id } : undefined}
                      onClick={(event) => event.stopPropagation()}
                      aria-label={fund ? `Open ${fund.name}` : "Open Untracked"}
                      className="w-0 overflow-hidden text-muted-foreground opacity-0 transition-all duration-200 group-focus-within:w-6 group-focus-within:opacity-100 group-hover:w-6 group-hover:opacity-100"
                    >
                      <ChevronRight className="ml-2 size-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
