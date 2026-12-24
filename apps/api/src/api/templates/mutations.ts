import type {
  TransactionTemplateFundMove,
  TransactionTemplateTransaction,
} from "@maille/core/activities";
import { and, eq, like } from "drizzle-orm";
import { GraphQLError } from "graphql";

import { TransactionSchema } from "@/api/activities/schemas";
import { builder } from "@/api/builder";
import { addEvent } from "@/api/events";
import { idPattern } from "@/api/idPrefix";
import { db } from "@/database";
import { applyTransactionTemplate } from "@/services/templates";
import { transactionTemplates } from "@/tables";

import { TransactionTemplateSchema, TransactionTemplateTransactionInput } from "./schemas";

type TemplateTransactionInput = Omit<TransactionTemplateTransaction, "fundMoves"> & {
  fundMoves?:
    | (Omit<TransactionTemplateFundMove, "fromFund" | "toFund" | "note"> & {
        fromFund?: string | null;
        toFund?: string | null;
        note?: string | null;
      })[]
    | null;
};

const normalizeTemplateTransactions = (
  transactions: TemplateTransactionInput[],
): TransactionTemplateTransaction[] =>
  transactions.map((transaction) => ({
    amount: transaction.amount,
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
      fromFund: move.fromFund ?? null,
      toFund: move.toFund ?? null,
      amount: move.amount,
      note: move.note ?? null,
    })),
  }));

const validateName = (name: string) => {
  if (!name.trim()) {
    throw new GraphQLError("Transaction template name is required");
  }
  return name.trim();
};

const validateTransactions = (transactions: TransactionTemplateTransaction[]) => {
  if (transactions.length === 0) {
    throw new GraphQLError("A transaction template needs at least one transaction");
  }
  for (const transaction of transactions) {
    if (
      !Number.isFinite(transaction.amount) ||
      transaction.amount <= 0 ||
      !transaction.fromAccount ||
      !transaction.toAccount
    ) {
      throw new GraphQLError("Each template transaction needs two accounts and a positive amount");
    }
    const fundMoves = transaction.fundMoves ?? [];
    if (fundMoves.some((move) => !Number.isFinite(move.amount) || move.amount < 0)) {
      throw new GraphQLError("Template fund move amounts cannot be negative");
    }
    const allocated = fundMoves.reduce((sum, move) => sum + move.amount, 0);
    if (allocated - transaction.amount > 0.000001) {
      throw new GraphQLError("Template fund moves exceed their transaction amount");
    }
  }
  return transactions;
};

export const registerTransactionTemplatesMutations = () => {
  builder.mutationField("createTransactionTemplate", (t) =>
    t.field({
      type: TransactionTemplateSchema,
      args: {
        id: t.arg({ type: "String" }),
        name: t.arg.string(),
        transactions: t.arg({
          type: [TransactionTemplateTransactionInput],
        }),
      },
      resolve: async (root, args, ctx) => {
        const created = await db
          .insert(transactionTemplates)
          .values({
            id: args.id,
            user: ctx.user.id,
            name: validateName(args.name),
            transactions: validateTransactions(normalizeTemplateTransactions(args.transactions)),
          })
          .returning();
        const template = created[0];
        if (!template) {
          throw new GraphQLError("Failed to create transaction template");
        }

        await addEvent({
          type: "createTransactionTemplate",
          payload: {
            id: template.id,
            name: template.name,
            transactions: template.transactions,
            createdAt: template.createdAt.toISOString(),
            updatedAt: template.updatedAt.toISOString(),
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return template;
      },
    }),
  );

  builder.mutationField("updateTransactionTemplate", (t) =>
    t.field({
      type: TransactionTemplateSchema,
      args: {
        id: t.arg({ type: "String" }),
        name: t.arg.string({ required: false }),
        transactions: t.arg({
          type: [TransactionTemplateTransactionInput],
          required: false,
        }),
      },
      resolve: async (root, args, ctx) => {
        const existing = (
          await db
            .select()
            .from(transactionTemplates)
            .where(
              and(
                like(transactionTemplates.id, idPattern(args.id)),
                eq(transactionTemplates.user, ctx.user.id),
              ),
            )
            .limit(1)
        )[0];
        if (!existing) {
          throw new GraphQLError("Transaction template not found");
        }

        const updates: { name?: string; transactions?: TransactionTemplateTransaction[] } = {};
        if (args.name !== undefined && args.name !== null) {
          updates.name = validateName(args.name);
        }
        if (args.transactions !== undefined && args.transactions !== null) {
          updates.transactions = validateTransactions(
            normalizeTemplateTransactions(args.transactions),
          );
        }

        const updated = await db
          .update(transactionTemplates)
          .set(updates)
          .where(eq(transactionTemplates.id, existing.id))
          .returning();
        const template = updated[0];
        if (!template) {
          throw new GraphQLError("Failed to update transaction template");
        }

        await addEvent({
          type: "updateTransactionTemplate",
          payload: {
            id: template.id,
            ...updates,
            updatedAt: template.updatedAt.toISOString(),
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return template;
      },
    }),
  );

  builder.mutationField("deleteTransactionTemplate", (t) =>
    t.field({
      type: "Boolean",
      args: { id: t.arg({ type: "String" }) },
      resolve: async (root, args, ctx) => {
        const existing = (
          await db
            .select()
            .from(transactionTemplates)
            .where(
              and(
                like(transactionTemplates.id, idPattern(args.id)),
                eq(transactionTemplates.user, ctx.user.id),
              ),
            )
            .limit(1)
        )[0];
        if (!existing) {
          throw new GraphQLError("Transaction template not found");
        }

        await db.delete(transactionTemplates).where(eq(transactionTemplates.id, existing.id));
        await addEvent({
          type: "deleteTransactionTemplate",
          payload: { id: existing.id },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });
        return true;
      },
    }),
  );

  builder.mutationField("applyTransactionTemplate", (t) =>
    t.field({
      type: [TransactionSchema],
      args: {
        activityId: t.arg({ type: "String" }),
        templateId: t.arg({ type: "String" }),
        amount: t.arg({ type: "Float", required: false }),
      },
      resolve: (root, args, ctx) => applyTransactionTemplate(ctx.user.id, ctx.session.id, args),
    }),
  );
};
