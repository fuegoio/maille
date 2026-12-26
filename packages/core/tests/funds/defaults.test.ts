import type { Account } from "@maille/core/accounts";
import type { Fund, FundAllocation, FundMove } from "@maille/core/funds";
import type { Transaction } from "@maille/core/activities";

import { AccountType } from "@maille/core/accounts";
import { describe, expect, it } from "vitest";

import {
  classifyFundMoves,
  getDefaultFundByAccount,
  type PositionsInput,
} from "@maille/core/funds";

const account = (
  id: string,
  type: AccountType = AccountType.BANK_ACCOUNT,
  startingBalance = 0,
  defaultFund: string | null = null,
): Pick<Account, "id" | "type" | "startingBalance" | "defaultFund"> => ({
  id,
  type,
  startingBalance,
  defaultFund,
});

const fund = (id: string, startDate: Date | null = null): Fund => ({
  id,
  name: id,
  color: "#818cf8",
  startDate,
  endDate: null,
  parentFund: null,
});

const allocation = (
  id: string,
  fundId: string,
  accountId: string,
  amount: number,
): FundAllocation => ({ id, fund: fundId, account: accountId, amount });

const leg = (id: string, partial: Partial<Omit<FundMove, "id">>): FundMove => ({
  fromFund: null,
  toFund: null,
  amount: 0,
  date: new Date("2026-01-01"),
  note: null,
  transaction: null,
  id,
  ...partial,
});

const transaction = (
  id: string,
  amount: number,
  fromAccount: string,
  toAccount: string,
  fundMoves: FundMove[] = [],
): Transaction => ({
  id,
  amount,
  fromAccount,
  toAccount,
  fundMoves,
});

const activity = (id: string, date: string, transactions: Transaction[]) => ({
  date: new Date(date),
  transactions,
});

// Checking: 700 house, 200 liquid, 100 untracked; savings: 300 house;
// cash: entirely untracked; groceries: an expense account.
const accounts = [
  account("checking", AccountType.BANK_ACCOUNT, 1000),
  account("savings", AccountType.BANK_ACCOUNT),
  account("cash", AccountType.BANK_ACCOUNT, 50),
  account("groceries", AccountType.EXPENSE),
];
const funds = [fund("house"), fund("liquid")];
const fundAllocations = [
  allocation("a1", "house", "checking", 700),
  allocation("a2", "liquid", "checking", 200),
  allocation("a3", "house", "savings", 300),
];

const build = (overrides: Partial<PositionsInput> = {}): PositionsInput => ({
  accounts,
  funds,
  fundAllocations,
  activities: [],
  startingDate: new Date("2025-01-01"),
  ...overrides,
});

describe("getDefaultFundByAccount", () => {
  it("an account's default fund is the one holding the most of it", () => {
    const defaults = getDefaultFundByAccount(build());
    expect(defaults.get("checking")).toBe("house");
    expect(defaults.get("savings")).toBe("house");
    expect(defaults.get("cash")).toBe(null);
    // The expense account holds no position at all
    expect(defaults.get("groceries")).toBe(undefined);
  });

  it("an account no fund currently claims maps to null (untracked)", () => {
    // House claimed 500 of checking, then a leg spent it all: no fund
    // holds any of the balance anymore, so new money there stays untracked.
    const defaults = getDefaultFundByAccount(
      build({
        funds: [fund("house")],
        fundAllocations: [allocation("a1", "house", "checking", 500)],
        activities: [
          activity("act-1", "2026-01-05", [
            transaction("t1", 500, "checking", "groceries", [
              leg("l1", { fromFund: "house", toFund: null, amount: 500 }),
            ]),
          ]),
        ],
      }),
    );
    expect(defaults.get("checking")).toBe(null);
  });

  it("a stored defaultFund wins over the largest-share attribution", () => {
    // Checking's largest share is house, but its owner pinned liquid.
    const defaults = getDefaultFundByAccount(
      build({
        accounts: [
          account("checking", AccountType.BANK_ACCOUNT, 1000, "liquid"),
          account("savings", AccountType.BANK_ACCOUNT),
          account("cash", AccountType.BANK_ACCOUNT, 50),
          account("groceries", AccountType.EXPENSE),
        ],
      }),
    );
    expect(defaults.get("checking")).toBe("liquid");
    expect(defaults.get("savings")).toBe("house");
  });

  it("a stored defaultFund applies even when no fund holds the balance", () => {
    const defaults = getDefaultFundByAccount(
      build({
        accounts: [account("cash", AccountType.BANK_ACCOUNT, 50, "house")],
        fundAllocations: [],
      }),
    );
    expect(defaults.get("cash")).toBe("house");
  });
});

describe("classifyFundMoves", () => {
  const defaultFundByAccount = getDefaultFundByAccount(build());

  it("a balance-to-balance transaction pins both sides to their defaults", () => {
    const moves = classifyFundMoves({
      fromAccount: "checking",
      toAccount: "savings",
      amount: 100,
      accounts,
      defaultFundByAccount,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      fromFund: "house",
      toFund: "house",
      amount: 100,
      note: null,
      // Fund moves date with their activity, never the staging moment
      date: new Date("2026-01-15"),
    });
  });

  it("an expense side stays out of the classification", () => {
    const moves = classifyFundMoves({
      fromAccount: "checking",
      toAccount: "groceries",
      amount: 100,
      accounts,
      defaultFundByAccount,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]?.fromFund).toBe("house");
    expect(moves[0]?.toFund).toBe(null);
  });

  it("a revenue side feeds the balance side's default fund", () => {
    const moves = classifyFundMoves({
      fromAccount: "salary",
      toAccount: "checking",
      amount: 100,
      accounts: [...accounts, account("salary", AccountType.REVENUE)],
      defaultFundByAccount,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]?.fromFund).toBe(null);
    expect(moves[0]?.toFund).toBe("house");
  });

  it("money between unclassified accounts stays untracked (no leg)", () => {
    const moves = classifyFundMoves({
      fromAccount: "cash",
      toAccount: "groceries",
      amount: 100,
      accounts,
      defaultFundByAccount,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(0);
  });
});
