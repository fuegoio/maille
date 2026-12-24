import { getActivitySharingsReconciliation } from "@maille/core/activities";
import {
  scaleTransactionTemplateTransactions,
  type TransactionTemplate,
} from "@maille/core/transactions";
import { buildAddTransactionEntry, buildRemoveTransactionEntry } from "@maille/core/history";
import { and, eq, inArray, like } from "drizzle-orm";
import { GraphQLError } from "graphql";

import { addEvent } from "@/api/events";
import { serializeFundMoves } from "@/api/funds/transactions";
import { computeHistory, emitHistoryEvents } from "@/api/history/history";
import { loadHistoryLabels, transactionLeg } from "@/api/history/labels";
import { idPattern } from "@/api/idPrefix";
import { db } from "@/database";
import { getActivitySharings } from "@/services/sharing";
import { insertActivityTransaction } from "@/services/transaction-input";
import type { TransactionInputArgs } from "@/services/transaction-input";
import { activities, activitiesSharing, transactionTemplates, transactions } from "@/tables";

export async function getTransactionTemplate(
  userId: string,
  id: string,
  executor: Pick<typeof db, "select"> = db,
) {
  const template = (
    await executor
      .select()
      .from(transactionTemplates)
      .where(
        and(like(transactionTemplates.id, idPattern(id)), eq(transactionTemplates.user, userId)),
      )
      .limit(1)
  )[0];

  if (!template) {
    throw new GraphQLError("Transaction template not found");
  }

  return template;
}

export function validateTransactionTemplateTransactions(
  transactions: TransactionTemplate["transactions"],
) {
  if (transactions.length === 0) {
    throw new GraphQLError("A transaction template needs at least one transaction");
  }
  for (const transaction of transactions) {
    if (
      !Number.isFinite(transaction.amount) ||
      transaction.amount <= 0 ||
      !transaction.fromAccount?.trim() ||
      !transaction.toAccount?.trim()
    ) {
      throw new GraphQLError("Each template transaction needs two accounts and a positive amount");
    }
    const fundMoves = transaction.fundMoves ?? [];
    for (const move of fundMoves) {
      if (!Number.isFinite(move.amount) || move.amount <= 0) {
        throw new GraphQLError("Template fund move amounts must be greater than zero");
      }
      if (!move.fromFund && !move.toFund) {
        throw new GraphQLError("Each template fund move needs a fromFund or toFund");
      }
    }
    const allocated = fundMoves.reduce((sum, move) => sum + move.amount, 0);
    if (allocated - transaction.amount > 0.000001) {
      throw new GraphQLError("Template fund moves exceed their transaction amount");
    }
  }
  return transactions;
}

export function instantiateTransactionTemplate(
  template: Pick<TransactionTemplate, "transactions">,
  baseAmount: number,
): TransactionInputArgs[] {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    throw new GraphQLError("Template base amount must be greater than zero");
  }
  validateTransactionTemplateTransactions(template.transactions);

  return scaleTransactionTemplateTransactions(template.transactions, baseAmount).map(
    (transaction) => ({
      ...transaction,
      id: crypto.randomUUID(),
      fundMoves: (transaction.fundMoves ?? []).map((move) => ({
        ...move,
        id: crypto.randomUUID(),
      })),
    }),
  );
}

export async function applyTransactionTemplate(
  userId: string,
  clientId: string,
  args: {
    activityId: string;
    templateId: string;
    amount?: number | null;
  },
) {
  const writer = { user: { id: userId }, session: { id: clientId } };
  const labels = await loadHistoryLabels(userId);
  const result = await db.transaction(async (tx) => {
    const activity = (
      await tx
        .select()
        .from(activities)
        .where(and(like(activities.id, idPattern(args.activityId)), eq(activities.user, userId)))
        .limit(1)
        .for("update")
    )[0];

    if (!activity) {
      throw new GraphQLError("Activity not found");
    }

    const template = await getTransactionTemplate(userId, args.templateId, tx);
    const previousTransactions = await tx
      .select()
      .from(transactions)
      .where(eq(transactions.activity, activity.id));
    const baseAmount =
      args.amount ?? previousTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
    const inputs = instantiateTransactionTemplate(template, baseAmount);
    const newTransactions: Awaited<ReturnType<typeof insertActivityTransaction>>[] = [];

    for (const input of inputs) {
      newTransactions.push(
        await insertActivityTransaction(userId, activity.id, activity.date, input, tx),
      );
    }

    if (previousTransactions.length > 0) {
      await tx.delete(transactions).where(
        inArray(
          transactions.id,
          previousTransactions.map((transaction) => transaction.id),
        ),
      );
    }

    const historyResult = computeHistory(writer, activity.history, [
      ...previousTransactions.map((transaction) =>
        buildRemoveTransactionEntry("activity", activity.id, {
          amount: transaction.amount,
          from: transactionLeg(
            transaction.fromAccount,
            transaction.fromAsset,
            transaction.fromCounterparty,
            labels,
          ),
          to: transactionLeg(
            transaction.toAccount,
            transaction.toAsset,
            transaction.toCounterparty,
            labels,
          ),
        }),
      ),
      ...newTransactions.map((transaction) =>
        buildAddTransactionEntry("activity", activity.id, {
          amount: transaction.amount,
          from: transactionLeg(
            transaction.fromAccount,
            transaction.fromAsset,
            transaction.fromCounterparty,
            labels,
          ),
          to: transactionLeg(
            transaction.toAccount,
            transaction.toAsset,
            transaction.toCounterparty,
            labels,
          ),
        }),
      ),
    ]);
    await tx
      .update(activities)
      .set({ history: historyResult.history })
      .where(eq(activities.id, activity.id));

    return { activity, previousTransactions, newTransactions, historyResult };
  });

  const { activity, previousTransactions, newTransactions, historyResult } = result;
  for (const transaction of previousTransactions) {
    await addEvent({
      type: "deleteTransaction",
      payload: { activityId: activity.id, id: transaction.id },
      createdAt: new Date(),
      clientId,
      user: userId,
    });
  }

  for (const transaction of newTransactions) {
    await addEvent({
      type: "addTransaction",
      payload: {
        activityId: activity.id,
        ...transaction,
        fundMoves: serializeFundMoves(transaction.fundMoves),
      },
      createdAt: new Date(),
      clientId,
      user: userId,
    });
  }
  await emitHistoryEvents(writer, historyResult.emitted);

  const sharingId = (
    await db.select().from(activitiesSharing).where(eq(activitiesSharing.activity, activity.id))
  )[0]?.sharingId;
  const activitySharings = sharingId
    ? await db.select().from(activitiesSharing).where(eq(activitiesSharing.sharingId, sharingId))
    : [];

  await Promise.all(
    activitySharings.map(async (activitySharing) => {
      await addEvent({
        type: "updateActivitySharing",
        payload: {
          activityId: activitySharing.activity,
          sharing: getActivitySharingsReconciliation(
            await getActivitySharings(activitySharing.activity, activitySharing.user),
            activitySharing.user,
          ),
        },
        createdAt: new Date(),
        clientId,
        user: activitySharing.user,
      });
    }),
  );

  return newTransactions;
}
