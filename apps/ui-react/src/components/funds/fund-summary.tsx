import { AccountType, type Account } from "@maille/core/accounts";
import { Link } from "@tanstack/react-router";
import { addDays, eachDayOfInterval, startOfDay, subDays } from "date-fns";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { useFundMoves } from "@/hooks/use-fund-moves";
import { getAccountTypeShadeColor } from "@/lib/account-progress-color";
import { cn } from "@/lib/utils";
import {
  getAllocationsLandedBetweenDates,
  getFundChildren,
  getFundDirectBalance,
  getFundSpreadAcrossAccounts,
  getFundTreeBalanceAtDate,
  getFundTreeFlowsBetweenDates,
  getFundTreeSpreadAcrossAccounts,
  getUntrackedBalanceAtDate,
  getUntrackedByAccountAtDate,
  isLegNullSideUntracked,
} from "@/logic/funds";
import {
  useAccounts,
  ACCOUNT_TYPES_COLOR,
  ACCOUNT_TYPES_NAME,
} from "@/stores/accounts";
import { useActivities } from "@/stores/activities";
import { useAuth } from "@/stores/auth";
import { useFunds } from "@/stores/funds";

interface FundSummaryProps {
  /** The fund to summarize; null is Untracked (the null side of moves). */
  fundId: string | null;
  /** The account currently filtering the fund's moves. */
  accountFilter?: string;
  /** Set the account filtering the moves; undefined clears. */
  onAccountFilterChange?: (account: string | undefined) => void;
  /** "none" narrows the rollups to the fund's own money, excluding subfunds. */
  subfundFilter?: "none";
  /** Set the subfund filter; undefined clears. */
  onSubfundFilterChange?: (value: "none" | undefined) => void;
}

interface AccountSpreadEntry {
  account: Account;
  amount: number;
}

// Balance types first, P&L last, mirroring the periods accounts summary.
const ACCOUNT_SPREAD_TYPE_ORDER = [
  AccountType.BANK_ACCOUNT,
  AccountType.INVESTMENT_ACCOUNT,
  AccountType.CASH,
  AccountType.LIABILITIES,
  AccountType.ASSETS,
  AccountType.EXPENSE,
  AccountType.REVENUE,
];

export function FundSummary({
  fundId,
  accountFilter,
  onAccountFilterChange,
  subfundFilter,
  onSubfundFilterChange,
}: FundSummaryProps) {
  const currencyFormatter = useCurrencyFormatter();
  const chartAnimation = useChartAnimation();
  const funds = useFunds((state) => state.funds);
  const fundMoves = useFundMoves();
  const fundAllocations = useFunds((state) => state.fundAllocations);
  const accounts = useAccounts((state) => state.accounts);
  const activities = useActivities((state) => state.activities);
  const user = useAuth((state) => state.user);

  const today = startOfDay(new Date());
  const thirtyDaysAgo = subDays(today, 29);
  // The chart's first day is its baseline: its flows sit in the starting
  // point, not in the movement the line shows. In / Out start after it,
  // and stop at today — future activities are previsions, not money that
  // has landed yet.
  const flowsStart = addDays(thirtyDaysAgo, 1);
  const flowsEnd = addDays(today, 1);

  const positionsInput = useMemo(
    () =>
      user
        ? {
            accounts,
            activities,
            funds,
            fundAllocations,
            startingDate: user.startingDate,
          }
        : null,
    [user, accounts, activities, funds, fundAllocations],
  );

  // A real fund's numbers are its subtree's: money that entered the tree
  // minus money that left it. Untracked is the complement: balance accounts'
  // total minus what funds claim.
  const getFundBalanceAtDate = (date: Date) => {
    if (!user) return 0;
    if (fundId === null) {
      return getUntrackedBalanceAtDate({
        accounts,
        activities,
        funds,
        fundAllocations,
        date,
        startingDate: user.startingDate,
      });
    }

    return getFundTreeBalanceAtDate(
      fundId,
      funds,
      fundMoves,
      fundAllocations,
      user.startingDate,
      date,
    );
  };

  const balance = getFundBalanceAtDate(today);
  const balancePrev = getFundBalanceAtDate(thirtyDaysAgo);
  // The prevision: where the balance lands once every future activity has
  // landed too
  const longTermBalance = getFundBalanceAtDate(new Date(9999, 11, 31));

  // A leg's null side facing an Expense or Revenue account is the outside
  // of the balance sheet, not Untracked — those legs never move Untracked
  // money and stay out of its flows. The transaction's account movement
  // tells the two null meanings apart.
  const transactionAccountsById = useMemo(() => {
    const map = new Map<string, { fromAccount: string; toAccount: string }>();
    for (const activity of activities) {
      for (const transaction of activity.transactions) {
        map.set(transaction.id, transaction);
      }
    }
    return map;
  }, [activities]);

  const flows =
    fundId === null || !user
      ? {
          in: fundMoves
            .filter(
              (m) =>
                m.date.getTime() >= flowsStart.getTime() &&
                m.date.getTime() < flowsEnd.getTime() &&
                m.toFund === null &&
                m.fromFund !== null &&
                isLegNullSideUntracked(
                  m,
                  m.transaction
                    ? (transactionAccountsById.get(m.transaction) ?? null)
                    : null,
                  accounts,
                ),
            )
            .reduce((total, m) => total + m.amount, 0),
          // New opening allocations claim money out of Untracked.
          out:
            fundMoves
              .filter(
                (m) =>
                  m.date.getTime() >= flowsStart.getTime() &&
                  m.date.getTime() < flowsEnd.getTime() &&
                  m.fromFund === null &&
                  m.toFund !== null &&
                  isLegNullSideUntracked(
                    m,
                    m.transaction
                      ? (transactionAccountsById.get(m.transaction) ?? null)
                      : null,
                    accounts,
                  ),
              )
              .reduce((total, m) => total + m.amount, 0) +
            (user
              ? getAllocationsLandedBetweenDates(
                  funds,
                  fundAllocations,
                  user.startingDate,
                  flowsStart,
                  today,
                )
              : 0),
        }
      : getFundTreeFlowsBetweenDates(
          fundId,
          funds,
          fundMoves,
          fundAllocations,
          user.startingDate,
          flowsStart,
          today,
        );
  const last30In = flows.in;
  const last30Out = flows.out;

  // The breakdown splits a parent's rollup into its own money and its
  // children's subtrees.
  const children = useMemo(
    () => (fundId === null ? [] : getFundChildren(fundId, funds)),
    [fundId, funds],
  );
  const directBalance =
    fundId === null
      ? null
      : getFundDirectBalance(fundId, fundMoves, fundAllocations);

  const childBalances = useMemo(
    () =>
      new Map(
        children.map((child) => [
          child.id,
          // A child row carries its own subtree rollup, one level deeper.
          user
            ? getFundTreeBalanceAtDate(
                child.id,
                funds,
                fundMoves,
                fundAllocations,
                user.startingDate,
                today,
              )
            : 0,
        ]),
      ),
    [children, funds, fundMoves, fundAllocations, user, today],
  );

  // Where the money sits: a fund spread across accounts, or Untracked
  // spread across accounts — the two questions positions answer. A fund
  // with subfunds answers for its whole subtree, matching the balance
  // above; the No subfund filter narrows it to the fund's own money.
  const accountSpread = useMemo<AccountSpreadEntry[]>(() => {
    if (!positionsInput) return [];
    const spread =
      fundId === null
        ? [
            ...getUntrackedByAccountAtDate({
              ...positionsInput,
              date: today,
            }).entries(),
          ]
            .filter(([, amount]) => Math.abs(amount) >= 0.01)
            .map(([accountId, amount]) => [accountId, amount] as const)
        : [
            ...(subfundFilter === "none"
              ? getFundSpreadAcrossAccounts({
                  ...positionsInput,
                  fundId,
                  date: today,
                })
              : getFundTreeSpreadAcrossAccounts({
                  ...positionsInput,
                  fundId,
                  date: today,
                })
            ).entries(),
          ]
            .filter(([, amount]) => Math.abs(amount) >= 0.01)
            .map(([accountId, amount]) => [accountId, amount] as const);
    return accounts
      .filter((account) =>
        spread.some(([accountId]) => accountId === account.id),
      )
      .map((account) => ({
        account,
        amount:
          spread.find(([accountId]) => accountId === account.id)?.[1] ?? 0,
      }));
  }, [positionsInput, fundId, accounts, today, subfundFilter]);

  // Accounts grouped by type, ordered and shaded like the periods accounts
  // summary. Negative positions still get a row, but only positive amounts
  // take bar width — a negative share has no meaningful physical proportion.
  const accountSpreadByType = useMemo(() => {
    const groups = new Map<AccountType, AccountSpreadEntry[]>();
    for (const entry of accountSpread) {
      const list = groups.get(entry.account.type);
      if (list) {
        list.push(entry);
      } else {
        groups.set(entry.account.type, [entry]);
      }
    }
    return ACCOUNT_SPREAD_TYPE_ORDER.filter((type) => groups.has(type)).map(
      (type) => {
        const entries = groups.get(type)!;
        return {
          type,
          entries,
          total: entries.reduce((total, { amount }) => total + amount, 0),
          positiveTotal: entries.reduce(
            (total, { amount }) => total + Math.max(0, amount),
            0,
          ),
        };
      },
    );
  }, [accountSpread]);

  const days = useMemo(
    () => eachDayOfInterval({ start: thirtyDaysAgo, end: today }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const chartData = useMemo(
    () =>
      days.map((date) => ({
        date: date.toISOString(),
        balance: getFundBalanceAtDate(date),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      days,
      fundMoves,
      fundAllocations,
      fundId,
      funds,
      accounts,
      activities,
      user,
    ],
  );

  const chartConfig = {
    views: { label: "Balance" },
    balance: {
      label: "Balance",
      color: "var(--color-foreground)",
    },
  } satisfies ChartConfig;

  return (
    <div className="w-full">
      <div className="border-b p-6">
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

        <div className="mt-4 flex items-center text-xs text-muted-foreground">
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
        className="aspect-auto h-[180px] w-full border-b p-3"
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

      {/* Direct subfunds, with the parent's own money closing the list as
          the residual of the balance above. */}
      {children.length > 0 && (
        <div className="border-b p-6">
          <div className="text-xs font-medium text-muted-foreground">
            Subfunds
          </div>
          <div className="-mx-3 mt-2">
            {children.map((child) => (
              <Link
                key={child.id}
                to="/funds/$id"
                params={{ id: child.id }}
                aria-label={`Open ${child.name}`}
                className="group flex h-9 items-center rounded px-3 text-sm transition-colors hover:bg-muted/50"
              >
                <div className="flex min-w-0 items-center">
                  <div
                    className="size-3 shrink-0 rounded-sm"
                    style={{ backgroundColor: child.color }}
                  />
                  <div className="ml-2 truncate">{child.name}</div>
                </div>
                <div className="flex-1" />
                <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                  {currencyFormatter.format(childBalances.get(child.id) ?? 0)}
                </div>
                <div className="w-0 overflow-hidden text-muted-foreground opacity-0 transition-all duration-200 group-focus-within:w-6 group-focus-within:opacity-100 group-hover:w-6 group-hover:opacity-100">
                  <ChevronRight className="ml-2 size-4" />
                </div>
              </Link>
            ))}
            {directBalance !== null &&
              (() => {
                const active = subfundFilter === "none";
                const selectDirect = () =>
                  onSubfundFilterChange?.(active ? undefined : "none");

                return (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={selectDirect}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectDirect();
                      }
                    }}
                    className={cn(
                      "group flex h-9 cursor-pointer items-center rounded px-3 pl-5 text-sm transition-colors",
                      active ? "bg-muted" : "hover:bg-muted/50",
                    )}
                  >
                    <div className="text-muted-foreground">No subfund</div>
                    <div className="flex-1" />
                    <div className="flex items-center">
                      <div
                        className={cn(
                          "mr-4 text-sm text-muted-foreground",
                          !active && "hidden group-hover:block",
                        )}
                      >
                        {active ? "Clear filter" : "Filter"}
                      </div>
                      <div className="font-mono text-sm text-muted-foreground">
                        {currencyFormatter.format(directBalance)}
                      </div>
                    </div>
                  </div>
                );
              })()}
          </div>
        </div>
      )}

      {/* Where the money sits: the fund's (or Untracked's) positions grouped
          by account type, like the periods accounts summary. */}
      {accountSpreadByType.length > 0 && (
        <div className="border-b p-6">
          <div className="text-xs font-medium text-muted-foreground">
            {fundId === null ? "Untracked across accounts" : "Across accounts"}
          </div>
          <div className="mt-2 space-y-3">
            {accountSpreadByType.map(
              ({ type, entries, total, positiveTotal }) => (
                <div key={type}>
                  <div className="flex h-8 items-center">
                    <div
                      className={cn(
                        "mr-2 size-3 shrink-0 rounded-full",
                        ACCOUNT_TYPES_COLOR[type],
                      )}
                    />
                    <div className="text-sm font-medium">
                      {ACCOUNT_TYPES_NAME[type]}
                    </div>
                    <div className="flex-1" />
                    <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                      {currencyFormatter.format(total)}
                    </div>
                  </div>

                  {positiveTotal > 0 && (
                    <div className="my-1 px-0.5">
                      <div className="flex h-2 w-full items-center overflow-hidden rounded-md bg-muted transition-all hover:h-4">
                        {entries.map((entry, index) => {
                          const amount = Math.max(0, entry.amount);
                          if (amount < 0.01) return null;
                          const percentage = (amount / positiveTotal) * 100;
                          return (
                            <Tooltip key={entry.account.id}>
                              <TooltipTrigger asChild>
                                <div
                                  className="h-full transition-all hover:opacity-50"
                                  style={{
                                    background: getAccountTypeShadeColor(
                                      type,
                                      index,
                                      entries.length,
                                    ).toString(),
                                    width: `${percentage}%`,
                                  }}
                                />
                              </TooltipTrigger>
                              <TooltipContent>
                                {entry.account.name} (
                                {Math.round(percentage * 100) / 100}%)
                              </TooltipContent>
                            </Tooltip>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {entries.map(({ account, amount }) => {
                    const active = accountFilter === account.id;
                    const selectAccount = () =>
                      onAccountFilterChange?.(active ? undefined : account.id);

                    return (
                      <div
                        key={account.id}
                        role="button"
                        tabIndex={0}
                        onClick={selectAccount}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectAccount();
                          }
                        }}
                        className={cn(
                          "group flex h-9 cursor-pointer items-center rounded pl-5 text-sm transition-colors",
                          active ? "bg-muted" : "hover:bg-muted/50",
                        )}
                      >
                        <div className="min-w-0 truncate">{account.name}</div>
                        <div className="flex-1" />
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
                            to="/accounts/$id"
                            params={{ id: account.id }}
                            onClick={(event) => event.stopPropagation()}
                            aria-label={`Open ${account.name}`}
                            className="w-0 overflow-hidden pr-0 text-muted-foreground opacity-0 transition-all duration-200 group-focus-within:w-6 group-focus-within:opacity-100 group-hover:mr-3 group-hover:w-6 group-hover:opacity-100"
                          >
                            <ChevronRight className="ml-2 size-4" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
