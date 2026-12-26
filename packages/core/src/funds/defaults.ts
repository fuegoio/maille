import { AccountType } from "#accounts/index.ts";
import type { Account } from "#accounts/index.ts";

import type { FundMove } from "./types";

/**
 * Classify a new transaction's money across funds: each balance-account
 * side is pinned to its account's defaultFund, exactly like setting the
 * side's fund chip by hand. Expense and revenue sides hold nothing, so
 * they stay out; with no defaultFund on either side the money is
 * Untracked (no leg). A staged move carries its activity's date: fund
 * moves always date with the activity they belong to, never the moment
 * of staging.
 */
export function classifyFundMoves({
  fromAccount,
  toAccount,
  amount,
  accounts,
  date,
}: {
  fromAccount: string;
  toAccount: string;
  amount: number;
  accounts: Pick<Account, "id" | "type" | "defaultFund">[];
  date: Date;
}): FundMove[] {
  const balanceFund = (accountId: string): string | null => {
    const account = accounts.find((a) => a.id === accountId);
    if (!account || account.type === AccountType.EXPENSE || account.type === AccountType.REVENUE) {
      return null;
    }
    return account.defaultFund;
  };

  const fromFund = balanceFund(fromAccount);
  const toFund = balanceFund(toAccount);

  if (fromFund === null && toFund === null) {
    return [];
  }

  return [
    {
      id: crypto.randomUUID(),
      fromFund,
      toFund,
      amount,
      note: null,
      date,
      transaction: null,
    },
  ];
}
