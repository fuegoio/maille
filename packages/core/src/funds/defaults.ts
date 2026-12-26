import { AccountType } from "#accounts/index.ts";
import type { Account } from "#accounts/index.ts";

import type { FundMove } from "./types";
import { computePositions, type PositionsInput } from "./positions";

/**
 * Every account's default fund: the account's stored defaultFund when one is
 * set, otherwise the fund holding the largest share of the account's
 * balance, Untracked excluded. Accounts no fund claims map to null — their
 * money is all Untracked, so new transactions on them stay unclassified.
 * One positions replay answers for all accounts at once.
 */
export function getDefaultFundByAccount(input: PositionsInput): Map<string, string | null> {
  const positions = computePositions(input);
  const defaults = new Map<string, string | null>();
  // An explicit choice on the account wins over the automatic attribution.
  for (const account of input.accounts) {
    if (account.defaultFund) defaults.set(account.id, account.defaultFund);
  }
  for (const [accountId, composition] of positions) {
    if (defaults.has(accountId)) continue;
    let defaultFund: string | null = null;
    let largestShare = 0;
    for (const [fundId, amount] of composition) {
      if (fundId === null || amount <= largestShare) continue;
      defaultFund = fundId;
      largestShare = amount;
    }
    defaults.set(accountId, defaultFund);
  }
  return defaults;
}

/**
 * Classify a new transaction's money across funds: each balance-account
 * side is pinned to its account's default fund, exactly like setting the
 * side's fund chip by hand. Expense and revenue sides hold nothing, so
 * they stay out; with no default on either side the money is Untracked
 * (no leg). A staged move carries its activity's date: fund moves always
 * date with the activity they belong to, never the moment of staging.
 */
export function classifyFundMoves({
  fromAccount,
  toAccount,
  amount,
  accounts,
  defaultFundByAccount,
  date,
}: {
  fromAccount: string;
  toAccount: string;
  amount: number;
  accounts: Pick<Account, "id" | "type">[];
  defaultFundByAccount: Map<string, string | null>;
  date: Date;
}): FundMove[] {
  const balanceFund = (accountId: string): string | null => {
    const account = accounts.find((a) => a.id === accountId);
    if (!account || account.type === AccountType.EXPENSE || account.type === AccountType.REVENUE) {
      return null;
    }
    return defaultFundByAccount.get(accountId) ?? null;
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
