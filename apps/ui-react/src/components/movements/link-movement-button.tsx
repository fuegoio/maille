import type { Activity } from "@maille/core/activities";
import type { Movement } from "@maille/core/movements";

import { getActivityMovementsReconciliatedByAccount } from "@maille/core/activities";
import _ from "lodash";
import {
  CircleCheck,
  CircleDotDashed,
  Euro,
  Landmark,
  Plus,
} from "lucide-react";
import * as React from "react";

import { AccountLabel } from "@/components/accounts/account-label";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { useListKeyboardNavigation } from "@/hooks/use-list-keyboard-navigation";
import {
  linkActivityHistoryEvent,
  linkMovementHistoryEvent,
} from "@/lib/history-events";
import { searchCompare } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { createMovementActivityMutation } from "@/mutations/movements";
import { useAccounts } from "@/stores/accounts";
import { useMovements } from "@/stores/movements";
import { useSync } from "@/stores/sync";

import {
  LinkDateFilter,
  matchesDateTolerance,
  TOLERANCE_TEXT,
  type DateTolerance,
} from "./link-date-filter";
import { LinkFilterChip } from "./link-filter-chip";

interface LinkMovementButtonProps {
  activity: Activity;
  account: string;
  className?: string;
}

export function LinkMovementButton({
  activity,
  account,
  className,
}: LinkMovementButtonProps) {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [filterAmount, setFilterAmount] = React.useState(true);
  const [filterAccount, setFilterAccount] = React.useState(true);
  const [filterUnreconciled, setFilterUnreconciled] = React.useState(true);
  const [dateTolerance, setDateTolerance] =
    React.useState<DateTolerance | null>(null);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const listboxId = React.useId();

  const mutate = useSync((state) => state.mutate);
  const movements = useMovements((state) => state.movements);
  const accounts = useAccounts((state) => state.accounts);
  const currencyFormatter = useCurrencyFormatter();

  const { candidates, matchesAmount, neededByAccount, hasAmountMatch } =
    React.useMemo(() => {
      // Amount still needed on each of the activity's accounts:
      // transaction total minus what linked movements already cover.
      const reconciliatedByAccount = getActivityMovementsReconciliatedByAccount(
        activity.transactions,
        activity.movements,
        accounts,
        (movementId) => movements.find((m) => m.id === movementId),
      );
      const neededByAccount = new Map(
        reconciliatedByAccount.map((rba) => [
          rba.account,
          _.round(rba.transactionTotal - rba.movementTotal, 2),
        ]),
      );

      const matchesAmount = (movement: Movement) =>
        neededByAccount.get(movement.account) !== undefined &&
        _.round(movement.amount, 2) === neededByAccount.get(movement.account);

      const candidates = movements.filter(
        (movement) =>
          !movement.activities.some((ma) => ma.activity === activity.id),
      );

      const hasAmountMatch = candidates.some(matchesAmount);

      return { candidates, matchesAmount, neededByAccount, hasAmountMatch };
    }, [movements, accounts, activity]);

  // The amount filter has priority over the date filter: when a
  // movement matches the needed amount it must stay visible, so the
  // date filter is then disabled and treated as off.
  const effectiveDateTolerance = hasAmountMatch ? null : dateTolerance;

  // Enable each filter by default only while at least one candidate
  // still matches the filters enabled so far, so the dialog never
  // opens on an empty list. The amount filter is decided first, over
  // all candidates. The date filter is never enabled by default: it
  // stays a manual option, only available when no movement matches
  // the needed amount.
  const computeDefaultFilters = () => {
    let pool = candidates;
    const amount = pool.some(matchesAmount);
    if (amount) pool = pool.filter(matchesAmount);
    const accountFilter = pool.some((movement) => movement.account === account);
    if (accountFilter) pool = pool.filter((m) => m.account === account);
    const unreconciled = pool.some(
      (movement) => movement.status !== "completed",
    );
    return { date: null, amount, account: accountFilter, unreconciled };
  };

  const resetFilters = () => {
    setSearch("");
    const defaults = computeDefaultFilters();
    setDateTolerance(defaults.date);
    setFilterAmount(defaults.amount);
    setFilterAccount(defaults.account);
    setFilterUnreconciled(defaults.unreconciled);
  };

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (open) resetFilters();
  };

  const {
    filteredMovements,
    amountMatchCount,
    reconciledCount,
    dateMatchCount,
  } = React.useMemo(() => {
    const baseMovements = filterAccount
      ? candidates.filter((movement) => movement.account === account)
      : candidates;

    const filtered = _.orderBy(
      baseMovements.filter((movement) => {
        if (
          effectiveDateTolerance !== null &&
          !matchesDateTolerance(
            movement.date,
            activity.date,
            effectiveDateTolerance,
          )
        )
          return false;
        if (filterAmount && !matchesAmount(movement)) return false;
        if (filterUnreconciled && movement.status === "completed") return false;
        if (search !== "" && !searchCompare(search, movement.name))
          return false;
        return true;
      }),
      [matchesAmount, "date"],
      ["desc", "desc"],
    );

    return {
      filteredMovements: filtered,
      dateMatchCount:
        effectiveDateTolerance !== null
          ? baseMovements.filter((movement) =>
              matchesDateTolerance(
                movement.date,
                activity.date,
                effectiveDateTolerance,
              ),
            ).length
          : 0,
      amountMatchCount: baseMovements.filter(matchesAmount).length,
      reconciledCount: baseMovements.filter(
        (movement) => movement.status === "completed",
      ).length,
    };
  }, [
    candidates,
    matchesAmount,
    account,
    filterAccount,
    filterAmount,
    filterUnreconciled,
    effectiveDateTolerance,
    search,
  ]);

  const neededAmount = neededByAccount.get(account) ?? 0;
  const accountName = accounts.find((a) => a.id === account)?.name;
  const hasActiveFilters =
    filterAmount ||
    !filterAccount ||
    filterUnreconciled ||
    effectiveDateTolerance !== null ||
    search !== "";

  const linkMovement = async (movement: Movement) => {
    const newId = crypto.randomUUID();
    const historyEvents = [
      linkMovementHistoryEvent(movement, activity, movement.amount),
      linkActivityHistoryEvent(activity, movement, movement.amount),
    ];
    mutate({
      name: "createMovementActivity",
      mutation: createMovementActivityMutation,
      variables: {
        id: newId,
        movementId: movement.id,
        activityId: activity.id,
        amount: movement.amount,
      },
      rollbackData: undefined,
      events: [
        {
          type: "createMovementActivity",
          payload: {
            id: newId,
            movement: movement.id,
            activity: activity.id,
            amount: movement.amount,
          },
        },
        ...historyEvents,
      ],
    });

    setDialogOpen(false);
  };

  const { highlightedIndex, listRef, handleKeyDown } =
    useListKeyboardNavigation({
      items: filteredMovements,
      onSelect: linkMovement,
      resetKey: `${dialogOpen}|${search}|${filterAmount}|${filterAccount}|${filterUnreconciled}|${effectiveDateTolerance}`,
    });

  const toggleFilter = (toggle: () => void) => {
    toggle();
    inputRef.current?.focus();
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={className}
            onClick={() => handleOpenChange(true)}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Link a movement</p>
        </TooltipContent>
      </Tooltip>

      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="flex max-h-[480px] flex-col sm:max-w-2xl">
          <DialogHeader>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="flex h-6 items-center rounded bg-muted px-2.5 text-xs font-medium text-foreground">
                {activity.name}
              </div>
              <div className="flex h-6 items-center rounded bg-muted px-2.5 font-mono text-xs font-medium text-muted-foreground">
                {currencyFormatter.format(neededAmount)} needed
              </div>
            </div>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search for a movement ..."
              className="h-10 min-w-0 flex-1 border-none bg-transparent pl-1 text-left text-lg text-foreground outline-none"
              ref={inputRef}
              aria-controls={listboxId}
              aria-activedescendant={
                highlightedIndex >= 0
                  ? `${listboxId}-option-${highlightedIndex}`
                  : undefined
              }
              autoFocus
            />

            <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
              <LinkFilterChip
                active={filterAmount}
                onToggle={() =>
                  toggleFilter(() => setFilterAmount(!filterAmount))
                }
                icon={<Euro className="size-3.5" />}
                tooltip={
                  <p>
                    {filterAmount
                      ? amountMatchCount > 0
                        ? `Amount filter on — ${amountMatchCount} movement${amountMatchCount === 1 ? "" : "s"} match${amountMatchCount === 1 ? "es" : ""} the needed amount.`
                        : `Amount filter on — no movement matches the ${currencyFormatter.format(neededAmount)} needed.`
                      : "Show only movements matching the amount needed on their account."}
                  </p>
                }
              >
                Amount
              </LinkFilterChip>

              <LinkFilterChip
                active={filterAccount}
                onToggle={() =>
                  toggleFilter(() => setFilterAccount(!filterAccount))
                }
                icon={<Landmark className="size-3.5" />}
                tooltip={
                  <p>
                    {filterAccount
                      ? `Only movements of ${accountName} are shown. Click to see all accounts.`
                      : `Movements of all accounts are shown. Click to restrict to ${accountName}.`}
                  </p>
                }
              >
                {filterAccount
                  ? (accountName ?? "This account")
                  : "All accounts"}
              </LinkFilterChip>

              <LinkFilterChip
                active={filterUnreconciled}
                onToggle={() =>
                  toggleFilter(() => setFilterUnreconciled(!filterUnreconciled))
                }
                icon={<CircleDotDashed className="size-3.5" />}
                tooltip={
                  <p>
                    {filterUnreconciled
                      ? `Reconciled movements are hidden${reconciledCount > 0 ? ` (${reconciledCount})` : ""}. Click to show all.`
                      : "Show only movements not yet reconciled."}
                  </p>
                }
              >
                To reconcile
              </LinkFilterChip>

              <LinkDateFilter
                tolerance={effectiveDateTolerance}
                disabled={hasAmountMatch}
                onChange={(value) =>
                  toggleFilter(() => setDateTolerance(value))
                }
                tooltip={
                  <p>
                    {hasAmountMatch
                      ? "Disabled while a movement matches the needed amount, so amount matches stay visible regardless of date."
                      : effectiveDateTolerance !== null
                        ? dateMatchCount > 0
                          ? `Date filter on — ${dateMatchCount} movement${dateMatchCount === 1 ? "" : "s"} dated ${TOLERANCE_TEXT[effectiveDateTolerance]} the activity (${activity.date.toLocaleDateString("fr-FR")}).`
                          : `Date filter on — no movement dated ${TOLERANCE_TEXT[effectiveDateTolerance]} the activity (${activity.date.toLocaleDateString("fr-FR")}).`
                        : "Show only movements dated the same day as the activity, or at most 1 or 2 days from it."}
                  </p>
                }
              />
            </div>
          </DialogHeader>

          <div
            ref={listRef}
            id={listboxId}
            role="listbox"
            className="flex-1 overflow-auto"
          >
            {filteredMovements.map((movement, index) => {
              const amountMatches =
                neededByAccount.get(movement.account) !== undefined &&
                _.round(movement.amount, 2) ===
                  neededByAccount.get(movement.account);
              const isHighlighted = index === highlightedIndex;
              return (
                <div
                  key={movement.id}
                  data-index={index}
                  role="option"
                  aria-selected={isHighlighted}
                  id={`${listboxId}-option-${index}`}
                  className={cn(
                    "flex h-10 shrink-0 cursor-pointer items-center rounded px-2 py-1 text-sm transition-colors hover:bg-muted",
                    isHighlighted && "bg-accent",
                  )}
                  onClick={() => linkMovement(movement)}
                >
                  <div className="hidden w-20 shrink-0 font-mono text-muted-foreground sm:block">
                    {movement.date.toLocaleDateString("fr-FR")}
                  </div>
                  <div className="w-10 shrink-0 font-mono text-muted-foreground sm:hidden">
                    {movement.date.toLocaleDateString("fr-FR", {
                      day: "2-digit",
                      month: "2-digit",
                    })}
                  </div>

                  {movement.status === "completed" ? (
                    <CircleCheck className="mx-1.5 size-4 shrink-0 text-indigo-300" />
                  ) : (
                    <CircleDotDashed className="mx-1.5 size-4 shrink-0 text-orange-300" />
                  )}

                  {!filterAccount && (
                    <div className="mr-1">
                      <AccountLabel accountId={movement.account} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-foreground">
                    {movement.name}
                  </div>
                  {amountMatches && (
                    <div className="mr-1 size-1.5 shrink-0 rounded-full bg-primary" />
                  )}
                  <div
                    className={cn(
                      "w-24 shrink-0 text-right font-mono whitespace-nowrap",
                      amountMatches ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {currencyFormatter.format(movement.amount)}
                  </div>
                </div>
              );
            })}

            {filteredMovements.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 py-6 text-sm text-muted-foreground">
                <p>
                  {hasActiveFilters
                    ? "No movements match the current filters."
                    : "No movements found."}
                </p>
                {hasActiveFilters && (
                  <Button variant="outline" size="sm" onClick={resetFilters}>
                    Reset filters
                  </Button>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
