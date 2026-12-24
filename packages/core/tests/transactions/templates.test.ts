import { describe, expect, it } from "vitest";

import type { Transaction } from "@maille/core/activities";
import {
  normalizeTransactionTemplateTransactions,
  scaleTransactionTemplateTransactions,
} from "@maille/core/transactions";

const transaction: Omit<Transaction, "id"> = {
  amount: 40,
  fromAccount: "bank",
  fromAsset: null,
  fromCounterparty: null,
  toAccount: "expense",
  toAsset: null,
  toCounterparty: null,
  fundMoves: [
    {
      id: "move",
      fromFund: "fund",
      toFund: null,
      amount: 40,
      date: new Date("2026-01-01"),
      note: null,
      transaction: "tx",
    },
  ],
};

describe("transaction templates", () => {
  it("normalizes transaction and fund move amounts and drops activity fields", () => {
    expect(normalizeTransactionTemplateTransactions([transaction], 100)).toEqual([
      {
        amount: 0.4,
        fromAccount: "bank",
        fromAsset: null,
        fromCounterparty: null,
        fromInvestment: null,
        fromQuantity: null,
        toAccount: "expense",
        toAsset: null,
        toCounterparty: null,
        toInvestment: null,
        toQuantity: null,
        fundMoves: [
          {
            id: "move",
            fromFund: "fund",
            toFund: null,
            amount: 0.4,
            note: null,
          },
        ],
      },
    ]);
  });

  it("scales transaction and fund move amounts when applied", () => {
    const [template] = normalizeTransactionTemplateTransactions([transaction], 100);
    expect(scaleTransactionTemplateTransactions([template!], 250)).toEqual([
      expect.objectContaining({
        amount: 100,
        fundMoves: [expect.objectContaining({ amount: 100 })],
      }),
    ]);
  });

  it("rejects a zero or negative base amount", () => {
    expect(() => normalizeTransactionTemplateTransactions([transaction], 0)).toThrow(
      "Template base amount must be greater than zero",
    );
    expect(() => scaleTransactionTemplateTransactions([], -1)).toThrow(
      "Template base amount must be greater than zero",
    );
  });
});
