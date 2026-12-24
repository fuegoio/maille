import { and, eq, like } from "drizzle-orm";
import { GraphQLError } from "graphql";

import { buildTransactionFundMoves, toFundMoves } from "@/api/funds/transactions";
import type { FundMoveInput } from "@/api/funds/types";
import { idPattern } from "@/api/idPrefix";
import { db } from "@/database";
import { accounts, assets, counterparties, investments, transactions } from "@/tables";

export type TransactionDb = Pick<typeof db, "select" | "insert">;

export type TransactionInputArgs = {
  id: string;
  amount: number;
  fromAccount: string;
  fromAsset?: string | null;
  fromCounterparty?: string | null;
  fromInvestment?: string | null;
  fromQuantity?: number | null;
  toAccount: string;
  toAsset?: string | null;
  toCounterparty?: string | null;
  toInvestment?: string | null;
  toQuantity?: number | null;
  fundMoves?: FundMoveInput[] | null;
};

export async function resolveTransactionReferences(
  userId: string,
  transaction: TransactionInputArgs,
  executor: Pick<typeof db, "select"> = db,
) {
  const [
    fromAccountRow,
    toAccountRow,
    fromAssetRow,
    toAssetRow,
    fromCounterpartyRow,
    toCounterpartyRow,
    fromInvestmentRow,
    toInvestmentRow,
  ] = await Promise.all([
    executor
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(like(accounts.id, idPattern(transaction.fromAccount)), eq(accounts.user, userId)))
      .limit(1),
    executor
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(like(accounts.id, idPattern(transaction.toAccount)), eq(accounts.user, userId)))
      .limit(1),
    transaction.fromAsset
      ? executor
          .select({ id: assets.id })
          .from(assets)
          .where(and(like(assets.id, idPattern(transaction.fromAsset)), eq(assets.user, userId)))
          .limit(1)
      : Promise.resolve([]),
    transaction.toAsset
      ? executor
          .select({ id: assets.id })
          .from(assets)
          .where(and(like(assets.id, idPattern(transaction.toAsset)), eq(assets.user, userId)))
          .limit(1)
      : Promise.resolve([]),
    transaction.fromCounterparty
      ? executor
          .select({ id: counterparties.id })
          .from(counterparties)
          .where(
            and(
              like(counterparties.id, idPattern(transaction.fromCounterparty)),
              eq(counterparties.user, userId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    transaction.toCounterparty
      ? executor
          .select({ id: counterparties.id })
          .from(counterparties)
          .where(
            and(
              like(counterparties.id, idPattern(transaction.toCounterparty)),
              eq(counterparties.user, userId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    transaction.fromInvestment
      ? executor
          .select({ id: investments.id })
          .from(investments)
          .where(
            and(
              like(investments.id, idPattern(transaction.fromInvestment)),
              eq(investments.user, userId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    transaction.toInvestment
      ? executor
          .select({ id: investments.id })
          .from(investments)
          .where(
            and(
              like(investments.id, idPattern(transaction.toInvestment)),
              eq(investments.user, userId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
  ]);

  return {
    fromAccount: fromAccountRow[0]?.id ?? transaction.fromAccount,
    toAccount: toAccountRow[0]?.id ?? transaction.toAccount,
    fromAsset: transaction.fromAsset ? fromAssetRow[0]?.id : transaction.fromAsset,
    toAsset: transaction.toAsset ? toAssetRow[0]?.id : transaction.toAsset,
    fromCounterparty: transaction.fromCounterparty
      ? fromCounterpartyRow[0]?.id
      : transaction.fromCounterparty,
    toCounterparty: transaction.toCounterparty
      ? toCounterpartyRow[0]?.id
      : transaction.toCounterparty,
    fromInvestment: transaction.fromInvestment
      ? fromInvestmentRow[0]?.id
      : transaction.fromInvestment,
    toInvestment: transaction.toInvestment ? toInvestmentRow[0]?.id : transaction.toInvestment,
  };
}

export async function insertActivityTransaction(
  userId: string,
  activityId: string,
  activityDate: Date,
  transaction: TransactionInputArgs,
  executor: TransactionDb = db,
) {
  const references = await resolveTransactionReferences(userId, transaction, executor);
  const fundMoves = await buildTransactionFundMoves({
    userId,
    transactionDate: activityDate,
    amount: transaction.amount,
    fromAccount: references.fromAccount,
    toAccount: references.toAccount,
    fundMovesInput: transaction.fundMoves,
    executor,
  });
  const inserted = await executor
    .insert(transactions)
    .values({
      id: transaction.id,
      amount: transaction.amount,
      activity: activityId,
      fromQuantity: transaction.fromQuantity ?? null,
      toQuantity: transaction.toQuantity ?? null,
      fundMoves,
      ...references,
    })
    .returning();
  const newTransaction = inserted[0];

  if (!newTransaction) {
    throw new GraphQLError("Failed to create transaction");
  }

  return {
    ...newTransaction,
    fundMoves: toFundMoves(newTransaction.id, newTransaction.fundMoves),
  };
}
