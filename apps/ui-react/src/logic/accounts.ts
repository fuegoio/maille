import type { Account } from "@maille/core/accounts";
import type { Activity } from "@maille/core/activities";

import { AccountType } from "@maille/core/accounts";
import { startOfDay } from "date-fns";

export function getAccountBalanceAtDate({
  accountId,
  date,
  activities,
  accounts,
  startingDate,
  flow,
  rangeStart,
}: {
  accountId: string;
  date?: Date;
  activities: Activity[];
  accounts: Account[];
  startingDate: Date;
  flow?: "in" | "out";
  rangeStart?: Date;
}): number {
  const account = accounts.find((a) => a.id === accountId);
  if (!account) return 0;

  const transactionsTotal = activities
    .filter((a) => a.date >= startingDate)
    .filter((a) => {
      const d = startOfDay(a.date);
      if (rangeStart && d < rangeStart) return false;
      if (!date) return true;
      return d <= startOfDay(date);
    })
    .flatMap((a) => a.transactions)
    .filter(
      (t) =>
        ((flow === "in" || flow === undefined) && t.toAccount === accountId) ||
        ((flow === "out" || flow === undefined) && t.fromAccount === accountId),
    )
    .reduce((acc, t) => {
      if (t.fromAccount === accountId) return acc - t.amount;
      return acc + t.amount;
    }, 0);

  if (flow) return transactionsTotal;
  return (account.startingBalance ?? 0) + transactionsTotal;
}

export function getAccountsBalance({
  accountType,
  monthDate,
  activities,
  accounts,
  startDate,
}: {
  accountType: AccountType;
  monthDate: Date;
  activities: Activity[];
  accounts: Account[];
  startDate?: Date;
}) {
  const revenueAccounts = accounts
    .filter((account) => account.type === accountType)
    .map((account) => account.id);
  const revenue = activities
    .filter((a) => a.date >= (startDate ?? new Date(0)))
    .filter(
      (a) =>
        a.date.getFullYear() === monthDate.getFullYear() &&
        a.date.getMonth() === monthDate.getMonth(),
    )
    .flatMap((a) => a.transactions)
    .filter(
      (t) =>
        revenueAccounts.includes(t.fromAccount) ||
        revenueAccounts.includes(t.toAccount),
    )
    .reduce((acc, t) => {
      if (revenueAccounts.includes(t.fromAccount)) {
        return acc - t.amount;
      } else {
        return acc + t.amount;
      }
    }, 0);

  return revenue;
}

export function getBalanceForMonth({
  monthDate,
  startingDate,
  activities,
  accounts,
}: {
  monthDate: Date;
  /** Unset means the ledger has no lower bound (fresh signup). */
  startingDate: Date | null;
  activities: Activity[];
  accounts: Account[];
}): number {
  const revenue =
    getAccountsBalance({
      accountType: AccountType.REVENUE,
      monthDate,
      activities,
      accounts,
      startDate: startingDate ?? undefined,
    }) * -1;

  const expense = getAccountsBalance({
    accountType: AccountType.EXPENSE,
    monthDate,
    activities,
    accounts,
    startDate: startingDate ?? undefined,
  });

  // The recursion floor: the starting month when set, otherwise the
  // earliest month with activity — an unset starting date bounds nothing
  // below. Months at or before the floor take the opening balances plus
  // their own flows; later months accumulate from the previous one. The
  // floor comparison is a full date comparison: matching only the
  // month-of-year would corrupt every year sharing the starting month.
  const floor = startingDate
    ? new Date(startingDate.getFullYear(), startingDate.getMonth(), 1)
    : activities.reduce<Date | null>(
        (earliest, activity) =>
          earliest === null || activity.date < earliest
            ? activity.date
            : earliest,
        null,
      );
  const floorMonth = floor
    ? new Date(floor.getFullYear(), floor.getMonth(), 1)
    : new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);

  if (monthDate <= floorMonth) {
    const startingBalance = accounts
      .filter(
        (a) => ![AccountType.REVENUE, AccountType.EXPENSE].includes(a.type),
      )
      .reduce((total, account) => total + (account.startingBalance ?? 0), 0);
    return startingBalance + revenue - expense;
  }

  // Calculate the balance for the previous month
  const previousMonth = new Date(
    monthDate.getFullYear(),
    monthDate.getMonth() - 1,
    1,
  );
  const previousBalance = getBalanceForMonth({
    monthDate: previousMonth,
    startingDate,
    activities,
    accounts,
  });

  // Compute the balance for the current month
  return previousBalance + revenue - expense;
}
