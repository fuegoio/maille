import type { Account } from "@maille/core/accounts";
import type { Activity, Transaction } from "@maille/core/activities";

import { AccountType } from "@maille/core/accounts";
import { describe, expect, it } from "vitest";

import { getAccountsBalance, getBalanceForMonth } from "./accounts";

const account = (
  id: string,
  type: AccountType,
  startingBalance: number | null = null,
): Account => ({
  id,
  name: id,
  type,
  startingBalance,
  startingCashBalance: null,
  movements: false,
  default: false,
  defaultFund: null,
  sharing: [],
});

const transaction = (
  id: string,
  amount: number,
  fromAccount: string,
  toAccount: string,
): Transaction => ({
  id,
  amount,
  fromAccount,
  toAccount,
  fromAsset: null,
  toAsset: null,
  fromCounterparty: null,
  toCounterparty: null,
  fromInvestment: null,
  toInvestment: null,
  fromQuantity: null,
  toQuantity: null,
  fundMoves: [],
});

const activity = (
  id: string,
  date: string,
  transactions: Transaction[],
): Activity =>
  ({
    id,
    name: id,
    date: new Date(date),
    description: null,
    category: null,
    subcategory: null,
    project: null,
    transactions,
    amounts: {},
    types: [],
    status: "completed",
    sharing: [],
  }) as unknown as Activity;

const accounts = [
  account("bank", AccountType.BANK_ACCOUNT, 100),
  account("revenue", AccountType.REVENUE),
  account("expense", AccountType.EXPENSE),
];

// Salary 1000 in December 2026, rent 300 in December 2026,
// salary 2000 in December 2025 (same month-of-year, other year).
const activities = [
  activity("salary-2026", "2026-12-10", [
    transaction("t1", 1000, "revenue", "bank"),
  ]),
  activity("rent-2026", "2026-12-20", [
    transaction("t2", 300, "bank", "expense"),
  ]),
  activity("salary-2025", "2025-12-10", [
    transaction("t3", 2000, "revenue", "bank"),
  ]),
];

describe("getAccountsBalance", () => {
  it("counts only the requested year, not every year sharing the month", () => {
    const december2026 = new Date("2026-12-01");
    expect(
      getAccountsBalance({
        accountType: AccountType.REVENUE,
        monthDate: december2026,
        activities,
        accounts,
      }),
    ).toBe(-1000);
    const december2025 = new Date("2025-12-01");
    expect(
      getAccountsBalance({
        accountType: AccountType.REVENUE,
        monthDate: december2025,
        activities,
        accounts,
      }),
    ).toBe(-2000);
  });
});

describe("getBalanceForMonth", () => {
  it("accumulates across months from the starting month", () => {
    // Opening 100 + salary 1000 - rent 300 = 800 at end of December 2026.
    expect(
      getBalanceForMonth({
        monthDate: new Date("2026-12-01"),
        startingDate: new Date("2026-12-01"),
        activities,
        accounts,
      }),
    ).toBe(800);
  });

  it("carries the balance into later years without resetting on the starting month-of-year", () => {
    // December 2027 must not take the starting-month branch: the balance
    // carries over from December 2026 (800), with no 2027 flows.
    expect(
      getBalanceForMonth({
        monthDate: new Date("2027-12-01"),
        startingDate: new Date("2026-12-01"),
        activities,
        accounts,
      }),
    ).toBe(800);
  });

  it("terminates for months before the starting month", () => {
    expect(
      getBalanceForMonth({
        monthDate: new Date("2026-06-01"),
        startingDate: new Date("2026-12-01"),
        activities,
        accounts,
      }),
    ).toBe(100);
  });

  it("treats an unset starting date as no lower bound", () => {
    // No bound: the floor is the earliest activity month (December 2025),
    // so December 2026 accumulates salary-2025 + salary-2026 - rent-2026
    // on top of the opening 100.
    expect(
      getBalanceForMonth({
        monthDate: new Date("2026-12-01"),
        startingDate: null,
        activities,
        accounts,
      }),
    ).toBe(100 + 2000 + 1000 - 300);
  });

  it("handles an unset starting date with an empty ledger", () => {
    expect(
      getBalanceForMonth({
        monthDate: new Date("2026-12-01"),
        startingDate: null,
        activities: [],
        accounts,
      }),
    ).toBe(100);
  });
});
