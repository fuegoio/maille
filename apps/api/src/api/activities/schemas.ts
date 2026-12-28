import { builder } from "@/api/builder";
import { FundMoveSchema } from "@/api/funds/schemas";
import { HistoryEntrySchema } from "@/api/history/schemas";
import type {
  Activity,
  Transaction,
  ActivityMovement,
  ActivityCategory,
  ActivitySubCategory,
  ActivitySharing,
} from "@maille/core/activities";

export const ActivitySchema = builder.objectRef<Activity>("Activity");

ActivitySchema.implement({
  fields: (t) => ({
    id: t.field({
      type: "String",
      resolve: (parent) => parent.id,
    }),
    name: t.exposeString("name"),
    description: t.exposeString("description", { nullable: true }),
    date: t.field({
      type: "Date",
      resolve: (parent) => {
        return parent.date;
      },
    }),
    types: t.field({
      type: ["String"],
      resolve: (parent) => parent.types,
    }),
    amounts: t.field({
      type: ActivityAmountsSchema,
      resolve: (parent) => parent.amounts,
    }),
    category: t.field({
      type: "String",
      resolve: (parent) => parent.category,
      nullable: true,
    }),
    subcategory: t.field({
      type: "String",
      resolve: (parent) => parent.subcategory,
      nullable: true,
    }),
    project: t.field({
      type: "String",
      resolve: (parent) => parent.project,
      nullable: true,
    }),
    depreciation: t.field({
      type: "String",
      resolve: (parent) => parent.depreciation,
      nullable: true,
    }),
    amount: t.exposeFloat("amount"),
    status: t.exposeString("status"),
    transactions: t.field({
      type: [TransactionSchema],
      resolve: (parent) => parent.transactions,
    }),
    movements: t.field({
      type: [ActivityMovementSchema],
      resolve: (parent) => parent.movements,
    }),
    sharing: t.field({
      type: [ActivitySharingSchema],
      resolve: (parent) => parent.sharing,
    }),
    history: t.field({
      type: [HistoryEntrySchema],
      resolve: (parent) => parent.history ?? [],
    }),
  }),
});

export const ActivityAmountsSchema = builder.objectRef<{
  expense: number;
  revenue: number;
  investment: number;
  asset: number;
  neutral: number;
}>("ActivityAmounts");

ActivityAmountsSchema.implement({
  fields: (t) => ({
    expense: t.exposeFloat("expense"),
    revenue: t.exposeFloat("revenue"),
    investment: t.exposeFloat("investment"),
    asset: t.exposeFloat("asset"),
    neutral: t.exposeFloat("neutral"),
  }),
});

export const ActivityMovementSchema = builder.objectRef<ActivityMovement>("ActivityMovement");

ActivityMovementSchema.implement({
  fields: (t) => ({
    id: t.field({
      type: "String",
      resolve: (parent) => parent.id,
    }),
    movement: t.field({
      type: "String",
      resolve: (parent) => parent.movement,
    }),
    amount: t.exposeFloat("amount"),
  }),
});

export const ActivitySharingSchema = builder.objectRef<ActivitySharing>("ActivitySharing");

ActivitySharingSchema.implement({
  fields: (t) => ({
    user: t.field({
      type: "String",
      resolve: (parent) => parent.user,
    }),
    liability: t.exposeFloat("liability"),
    accounts: t.field({
      type: [ActivitySharingAccountSchema],
      resolve: (parent) => parent.accounts,
    }),
  }),
});

export const ActivitySharingAccountSchema = builder.objectRef<{
  account: string;
  amount: number;
}>("ActivitySharingAccount");

ActivitySharingAccountSchema.implement({
  fields: (t) => ({
    account: t.field({
      type: "String",
      resolve: (parent) => parent.account,
    }),
    amount: t.exposeFloat("amount"),
  }),
});

export const TransactionSchema = builder.objectRef<Transaction>("Transaction");

TransactionSchema.implement({
  fields: (t) => ({
    id: t.field({
      type: "String",
      resolve: (parent) => parent.id,
    }),
    amount: t.exposeFloat("amount"),
    fromAccount: t.field({
      type: "String",
      resolve: (parent) => parent.fromAccount,
    }),
    fromAsset: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.fromAsset,
    }),
    fromCounterparty: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.fromCounterparty,
    }),
    toAccount: t.field({
      type: "String",
      resolve: (parent) => parent.toAccount,
    }),
    toAsset: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.toAsset,
    }),
    toCounterparty: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.toCounterparty,
    }),
    fromInvestment: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.fromInvestment,
    }),
    fromQuantity: t.field({
      type: "Float",
      nullable: true,
      resolve: (parent) => parent.fromQuantity ?? null,
    }),
    toInvestment: t.field({
      type: "String",
      nullable: true,
      resolve: (parent) => parent.toInvestment,
    }),
    toQuantity: t.field({
      type: "Float",
      nullable: true,
      resolve: (parent) => parent.toQuantity ?? null,
    }),
    fundMoves: t.field({
      type: [FundMoveSchema],
      nullable: true,
      resolve: (parent) => parent.fundMoves ?? [],
    }),
  }),
});

export const ActivityCategorySchema = builder.objectRef<ActivityCategory>("ActivityCategory");

ActivityCategorySchema.implement({
  fields: (t) => ({
    id: t.field({
      type: "String",
      resolve: (parent) => parent.id,
    }),
    name: t.exposeString("name"),
    emoji: t.exposeString("emoji", {
      nullable: true,
    }),
    color: t.exposeString("color", {
      nullable: true,
    }),
  }),
});

export const ActivitySubCategorySchema =
  builder.objectRef<ActivitySubCategory>("ActivitySubCategory");

ActivitySubCategorySchema.implement({
  fields: (t) => ({
    id: t.field({
      type: "String",
      resolve: (parent) => parent.id,
    }),
    name: t.exposeString("name"),
    category: t.field({
      type: "String",
      resolve: (parent) => parent.category,
    }),
    emoji: t.exposeString("emoji", {
      nullable: true,
    }),
    color: t.exposeString("color", {
      nullable: true,
    }),
  }),
});

export const DeleteActivityResponseSchema = builder.objectRef<{
  id: string;
  success: boolean;
}>("DeleteActivityResponse");

DeleteActivityResponseSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    success: t.exposeBoolean("success"),
  }),
});

export const DeleteTransactionResponseSchema = builder.objectRef<{
  id: string;
  success: boolean;
}>("DeleteTransactionResponse");

DeleteTransactionResponseSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    success: t.exposeBoolean("success"),
  }),
});
