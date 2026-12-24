import type {
  TransactionTemplate,
  TransactionTemplateFundMove,
  TransactionTemplateTransaction,
} from "@maille/core/transactions";

import { builder } from "@/api/builder";

export type TransactionTemplateRow = Omit<TransactionTemplate, "createdAt" | "updatedAt"> & {
  createdAt: Date;
  updatedAt: Date;
};

export const TransactionTemplateFundMoveSchema = builder.objectRef<TransactionTemplateFundMove>(
  "TransactionTemplateFundMove",
);

TransactionTemplateFundMoveSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    fromFund: t.exposeString("fromFund", { nullable: true }),
    toFund: t.exposeString("toFund", { nullable: true }),
    amount: t.exposeFloat("amount"),
    note: t.exposeString("note", { nullable: true }),
  }),
});

export const TransactionTemplateTransactionSchema =
  builder.objectRef<TransactionTemplateTransaction>("TransactionTemplateTransaction");

TransactionTemplateTransactionSchema.implement({
  fields: (t) => ({
    amount: t.exposeFloat("amount"),
    fromAccount: t.exposeString("fromAccount"),
    fromAsset: t.exposeString("fromAsset", { nullable: true }),
    fromCounterparty: t.exposeString("fromCounterparty", { nullable: true }),
    fromInvestment: t.exposeString("fromInvestment", { nullable: true }),
    fromQuantity: t.exposeFloat("fromQuantity", { nullable: true }),
    toAccount: t.exposeString("toAccount"),
    toAsset: t.exposeString("toAsset", { nullable: true }),
    toCounterparty: t.exposeString("toCounterparty", { nullable: true }),
    toInvestment: t.exposeString("toInvestment", { nullable: true }),
    toQuantity: t.exposeFloat("toQuantity", { nullable: true }),
    fundMoves: t.field({
      type: [TransactionTemplateFundMoveSchema],
      resolve: (parent) => parent.fundMoves ?? [],
    }),
  }),
});

export const TransactionTemplateSchema =
  builder.objectRef<TransactionTemplateRow>("TransactionTemplate");

TransactionTemplateSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    name: t.exposeString("name"),
    transactions: t.field({
      type: [TransactionTemplateTransactionSchema],
      resolve: (parent) => parent.transactions,
    }),
    createdAt: t.field({ type: "Date", resolve: (parent) => parent.createdAt }),
    updatedAt: t.field({ type: "Date", resolve: (parent) => parent.updatedAt }),
  }),
});

export const TransactionTemplateFundMoveInput = builder.inputType(
  "TransactionTemplateFundMoveInput",
  {
    fields: (t) => ({
      id: t.field({ type: "String" }),
      fromFund: t.field({ type: "String", required: false }),
      toFund: t.field({ type: "String", required: false }),
      amount: t.float(),
      note: t.field({ type: "String", required: false }),
    }),
  },
);

export const TransactionTemplateTransactionInput = builder.inputType(
  "TransactionTemplateTransactionInput",
  {
    fields: (t) => ({
      amount: t.float(),
      fromAccount: t.field({ type: "String" }),
      fromAsset: t.field({ type: "String", required: false }),
      fromCounterparty: t.field({ type: "String", required: false }),
      fromInvestment: t.field({ type: "String", required: false }),
      fromQuantity: t.field({ type: "Float", required: false }),
      toAccount: t.field({ type: "String" }),
      toAsset: t.field({ type: "String", required: false }),
      toCounterparty: t.field({ type: "String", required: false }),
      toInvestment: t.field({ type: "String", required: false }),
      toQuantity: t.field({ type: "Float", required: false }),
      fundMoves: t.field({
        type: [TransactionTemplateFundMoveInput],
        required: false,
      }),
    }),
  },
);
