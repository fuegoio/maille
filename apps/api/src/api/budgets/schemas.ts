import type { ActivityType } from "@maille/core/activities";
import type { BudgetPeriod } from "@maille/core/budgets";
import { and, eq } from "drizzle-orm";

import { builder } from "@/api/builder";
import { db } from "@/database";
import { budgetAdjustments, budgetLevels, budgetOverrides } from "@/tables";

/** A budget row as stored: the target's type and category are flat columns. */
export type BudgetRecord = {
  id: string;
  name: string | null;
  type: ActivityType;
  category: string | null;
  period: BudgetPeriod;
  carryoverWindow: number | null;
  startDate: Date;
  endDate: Date | null;
};

export const BudgetLevelSchema = builder.objectRef<typeof budgetLevels.$inferSelect>("BudgetLevel");

BudgetLevelSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    budget: t.exposeString("budget"),
    amount: t.exposeFloat("amount"),
    effectiveFrom: t.field({
      type: "Date",
      resolve: (parent) => parent.effectiveFrom,
    }),
  }),
});

export const BudgetOverrideSchema =
  builder.objectRef<typeof budgetOverrides.$inferSelect>("BudgetOverride");

BudgetOverrideSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    budget: t.exposeString("budget"),
    periodStart: t.field({
      type: "Date",
      resolve: (parent) => parent.periodStart,
    }),
    amount: t.exposeFloat("amount"),
  }),
});

export const BudgetAdjustmentSchema =
  builder.objectRef<typeof budgetAdjustments.$inferSelect>("BudgetAdjustment");

BudgetAdjustmentSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    budget: t.exposeString("budget"),
    date: t.field({
      type: "Date",
      resolve: (parent) => parent.date,
    }),
    delta: t.exposeFloat("delta"),
    note: t.exposeString("note", { nullable: true }),
  }),
});

export const BudgetSchema = builder.objectRef<BudgetRecord>("Budget");

BudgetSchema.implement({
  fields: (t) => ({
    id: t.exposeString("id"),
    name: t.exposeString("name", { nullable: true }),
    type: t.exposeString("type"),
    category: t.exposeString("category", { nullable: true }),
    period: t.exposeString("period"),
    carryoverWindow: t.exposeInt("carryoverWindow", { nullable: true }),
    startDate: t.field({
      type: "Date",
      resolve: (parent) => parent.startDate,
    }),
    endDate: t.field({
      type: "Date",
      resolve: (parent) => parent.endDate,
      nullable: true,
    }),
    levels: t.field({
      type: [BudgetLevelSchema],
      resolve: async (parent, args, ctx) =>
        db
          .select()
          .from(budgetLevels)
          .where(and(eq(budgetLevels.budget, parent.id), eq(budgetLevels.user, ctx.user.id))),
    }),
    overrides: t.field({
      type: [BudgetOverrideSchema],
      resolve: async (parent, args, ctx) =>
        db
          .select()
          .from(budgetOverrides)
          .where(and(eq(budgetOverrides.budget, parent.id), eq(budgetOverrides.user, ctx.user.id))),
    }),
    adjustments: t.field({
      type: [BudgetAdjustmentSchema],
      resolve: async (parent, args, ctx) =>
        db
          .select()
          .from(budgetAdjustments)
          .where(
            and(eq(budgetAdjustments.budget, parent.id), eq(budgetAdjustments.user, ctx.user.id)),
          ),
    }),
  }),
});
