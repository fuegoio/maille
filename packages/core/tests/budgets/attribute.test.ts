import { describe, expect, it } from "vitest";

import { AccountType } from "@maille/core/accounts";
import { getActivityAmounts, ActivityType, type Transaction } from "@maille/core/activities";
import { getActivityAttributedAmounts, type AttributedAccount } from "@maille/core/budgets";

const account = (
  id: string,
  type: AccountType,
  proportion = 1,
): AttributedAccount & { movements: boolean } => ({
  id,
  type,
  proportion,
  movements: false,
});

const transaction = (
  partial: Partial<Transaction> & Pick<Transaction, "fromAccount" | "toAccount" | "amount">,
): Transaction => ({
  id: "tx",
  ...partial,
});

const checking = account("checking", AccountType.BANK_ACCOUNT);
const groceries = account("groceries", AccountType.EXPENSE);
const salary = account("salary", AccountType.REVENUE);

describe("getActivityAttributedAmounts", () => {
  it("matches getActivityAmounts when every account is unshared", () => {
    const transactions = [
      transaction({ fromAccount: "checking", toAccount: "groceries", amount: 100 }),
      transaction({ fromAccount: "salary", toAccount: "checking", amount: 3000 }),
      transaction({ fromAccount: "checking", toAccount: "savings", amount: 200 }),
    ];
    const accounts = [checking, groceries, salary, account("savings", AccountType.BANK_ACCOUNT)];

    expect(getActivityAttributedAmounts(transactions, accounts)).toEqual(
      getActivityAmounts(transactions, accounts),
    );
  });

  it("weights each leg by the proportion of its typed account", () => {
    const transactions = [
      transaction({ fromAccount: "checking", toAccount: "groceries", amount: 100 }),
    ];
    const accounts = [checking, account("groceries", AccountType.EXPENSE, 0.5)];

    const amounts = getActivityAttributedAmounts(transactions, accounts);
    expect(amounts[ActivityType.EXPENSE]).toBe(50);
  });

  it("attributes revenue by the revenue account's proportion", () => {
    const transactions = [
      transaction({ fromAccount: "salary", toAccount: "checking", amount: 3000 }),
    ];
    const accounts = [checking, account("salary", AccountType.REVENUE, 0.5)];

    const amounts = getActivityAttributedAmounts(transactions, accounts);
    expect(amounts[ActivityType.REVENUE]).toBe(1500);
  });

  it("nets refunds within the attributed share", () => {
    const transactions = [
      transaction({ fromAccount: "checking", toAccount: "groceries", amount: 100 }),
      transaction({ fromAccount: "groceries", toAccount: "checking", amount: 30 }),
    ];
    const accounts = [checking, account("groceries", AccountType.EXPENSE, 0.5)];

    const amounts = getActivityAttributedAmounts(transactions, accounts);
    expect(amounts[ActivityType.EXPENSE]).toBe(35);
  });

  it("weights neutral transactions by the destination account's proportion", () => {
    const transactions = [
      transaction({ fromAccount: "checking", toAccount: "joint", amount: 200 }),
    ];
    const accounts = [checking, account("joint", AccountType.BANK_ACCOUNT, 0.5)];

    const amounts = getActivityAttributedAmounts(transactions, accounts);
    expect(amounts[ActivityType.NEUTRAL]).toBe(100);
  });

  it("splits a shared expense across owners without double counting", () => {
    const transactions = [
      transaction({ fromAccount: "checking", toAccount: "groceries", amount: 100 }),
    ];
    // Each owner's ledger holds its own copy of the account at its share.
    const mine = getActivityAttributedAmounts(transactions, [
      checking,
      account("groceries", AccountType.EXPENSE, 0.5),
    ]);
    const theirs = getActivityAttributedAmounts(transactions, [
      checking,
      account("groceries", AccountType.EXPENSE, 0.5),
    ]);

    expect(mine[ActivityType.EXPENSE] + theirs[ActivityType.EXPENSE]).toBe(100);
  });
});
