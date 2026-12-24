import type { Transaction } from "../activities/types";

export type TransactionTemplateFundMove = {
  id: string;
  fromFund: string | null;
  toFund: string | null;
  amount: number;
  note: string | null;
};

export type TransactionTemplateTransaction = Omit<Transaction, "id" | "fundMoves"> & {
  fundMoves?: TransactionTemplateFundMove[];
};

export type TransactionTemplate = {
  id: string;
  name: string;
  transactions: TransactionTemplateTransaction[];
  createdAt?: string;
  updatedAt?: string;
};

const validateBaseAmount = (baseAmount: number) => {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    throw new Error("Template base amount must be greater than zero");
  }
};

export const normalizeTransactionTemplateTransactions = (
  transactions: Omit<Transaction, "id">[],
  baseAmount: number,
): TransactionTemplateTransaction[] => {
  validateBaseAmount(baseAmount);

  return transactions.map((transaction) => ({
    amount: transaction.amount / baseAmount,
    fromAccount: transaction.fromAccount,
    fromAsset: transaction.fromAsset ?? null,
    fromCounterparty: transaction.fromCounterparty ?? null,
    fromInvestment: transaction.fromInvestment ?? null,
    fromQuantity: transaction.fromQuantity ?? null,
    toAccount: transaction.toAccount,
    toAsset: transaction.toAsset ?? null,
    toCounterparty: transaction.toCounterparty ?? null,
    toInvestment: transaction.toInvestment ?? null,
    toQuantity: transaction.toQuantity ?? null,
    fundMoves: (transaction.fundMoves ?? []).map((move) => ({
      id: move.id,
      fromFund: move.fromFund,
      toFund: move.toFund,
      amount: move.amount / baseAmount,
      note: move.note,
    })),
  }));
};

export const scaleTransactionTemplateTransactions = (
  transactions: TransactionTemplateTransaction[],
  baseAmount: number,
): TransactionTemplateTransaction[] => {
  validateBaseAmount(baseAmount);

  return transactions.map((transaction) => ({
    ...transaction,
    amount: transaction.amount * baseAmount,

    fundMoves: (transaction.fundMoves ?? []).map((move) => ({
      ...move,
      amount: move.amount * baseAmount,
    })),
  }));
};
