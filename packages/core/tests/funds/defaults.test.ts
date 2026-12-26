import type { Account } from "@maille/core/accounts";

import { AccountType } from "@maille/core/accounts";
import { describe, expect, it } from "vitest";

import { classifyFundMoves } from "@maille/core/funds";

const account = (
  id: string,
  type: AccountType = AccountType.BANK_ACCOUNT,
  defaultFund: string | null = null,
): Pick<Account, "id" | "type" | "defaultFund"> => ({
  id,
  type,
  defaultFund,
});

// Checking and savings pin house; cash has no default fund; groceries is an
// expense account.
const accounts = [
  account("checking", AccountType.BANK_ACCOUNT, "house"),
  account("savings", AccountType.BANK_ACCOUNT, "house"),
  account("cash"),
  account("groceries", AccountType.EXPENSE),
];

describe("classifyFundMoves", () => {
  it("a balance-to-balance transaction pins both sides to their default funds", () => {
    const moves = classifyFundMoves({
      fromAccount: "checking",
      toAccount: "savings",
      amount: 100,
      accounts,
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
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]?.fromFund).toBe(null);
    expect(moves[0]?.toFund).toBe("house");
  });

  it("money between accounts without default funds stays untracked (no leg)", () => {
    const moves = classifyFundMoves({
      fromAccount: "cash",
      toAccount: "groceries",
      amount: 100,
      accounts,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(0);
  });

  it("a side without a default fund stays untracked while the other is pinned", () => {
    const moves = classifyFundMoves({
      fromAccount: "checking",
      toAccount: "cash",
      amount: 100,
      accounts,
      date: new Date("2026-01-15"),
    });
    expect(moves).toHaveLength(1);
    expect(moves[0]?.fromFund).toBe("house");
    expect(moves[0]?.toFund).toBe(null);
  });
});
