import { ActivityType } from "@maille/core/activities";
import { BUDGET_PERIODS, type BudgetPeriod } from "@maille/core/budgets";
import { and, eq, like } from "drizzle-orm";
import { GraphQLError } from "graphql";

import { addEvent } from "@/api/events";
import { idPattern } from "@/api/idPrefix";
import { builder } from "@/api/builder";
import { db } from "@/database";
import {
  activityCategories,
  budgetAdjustments,
  budgetLevels,
  budgetOverrides,
  budgets,
} from "@/tables";

import {
  BudgetAdjustmentSchema,
  BudgetLevelSchema,
  BudgetOverrideSchema,
  BudgetSchema,
} from "./schemas";

const getOwnedBudget = async (id: string, userId: string) => {
  const budget = (
    await db
      .select()
      .from(budgets)
      .where(and(eq(budgets.user, userId), like(budgets.id, idPattern(id))))
      .limit(1)
  )[0];
  if (!budget) {
    throw new GraphQLError("Budget not found");
  }
  return budget;
};

const parseType = (value: string): ActivityType => {
  if (!Object.values(ActivityType).includes(value as ActivityType)) {
    throw new GraphQLError(`Invalid activity type: ${value}`);
  }
  return value as ActivityType;
};

const parsePeriod = (value: string): BudgetPeriod => {
  if (!BUDGET_PERIODS.includes(value as BudgetPeriod)) {
    throw new GraphQLError(`Invalid budget period: ${value}`);
  }
  return value as BudgetPeriod;
};

const parseCarryoverWindow = (value: number | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 1) {
    throw new GraphQLError("carryoverWindow must be a positive integer or null");
  }
  return value;
};

const getOwnedCategory = async (id: string, userId: string): Promise<string> => {
  const category = (
    await db
      .select({ id: activityCategories.id })
      .from(activityCategories)
      .where(and(eq(activityCategories.user, userId), like(activityCategories.id, idPattern(id))))
      .limit(1)
  )[0];
  if (!category) {
    throw new GraphQLError("Category not found");
  }
  return category.id;
};

export const registerBudgetsMutations = () => {
  builder.mutationField("createBudget", (t) =>
    t.field({
      type: BudgetSchema,
      args: {
        id: t.arg({ type: "String" }),
        name: t.arg.string({ required: false }),
        type: t.arg({ type: "String" }),
        category: t.arg.string({ required: false }),
        period: t.arg({ type: "String" }),
        carryoverWindow: t.arg.int({ required: false }),
        startDate: t.arg({ type: "Date" }),
        endDate: t.arg({ type: "Date", required: false }),
      },
      resolve: async (root, args, ctx) => {
        const type = parseType(args.type);
        const period = parsePeriod(args.period);
        const carryoverWindow = parseCarryoverWindow(args.carryoverWindow);
        const category = args.category ? await getOwnedCategory(args.category, ctx.user.id) : null;

        const budget = (
          await db
            .insert(budgets)
            .values({
              id: args.id,
              user: ctx.user.id,
              name: args.name ?? null,
              type,
              category,
              period,
              carryoverWindow,
              startDate: args.startDate,
              endDate: args.endDate ?? null,
            })
            .returning()
        )[0];
        if (!budget) {
          throw new GraphQLError("Failed to create budget");
        }

        await addEvent({
          type: "createBudget",
          payload: {
            id: budget.id,
            name: budget.name,
            type: budget.type,
            category: budget.category,
            period: budget.period,
            carryoverWindow: budget.carryoverWindow,
            startDate: budget.startDate.toISOString(),
            endDate: budget.endDate ? budget.endDate.toISOString() : null,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return budget;
      },
    }),
  );

  builder.mutationField("updateBudget", (t) =>
    t.field({
      type: BudgetSchema,
      args: {
        id: t.arg({ type: "String" }),
        name: t.arg.string({ required: false }),
        type: t.arg.string({ required: false }),
        category: t.arg.string({ required: false }),
        period: t.arg.string({ required: false }),
        carryoverWindow: t.arg.int({ required: false }),
        startDate: t.arg({ type: "Date", required: false }),
        endDate: t.arg({ type: "Date", required: false }),
      },
      resolve: async (root, args, ctx) => {
        const budget = await getOwnedBudget(args.id, ctx.user.id);

        const updates: Partial<typeof budgets.$inferInsert> = {};
        if (args.name !== undefined) updates.name = args.name;
        if (args.type) updates.type = parseType(args.type);
        if (args.category !== undefined) {
          updates.category = args.category
            ? await getOwnedCategory(args.category, ctx.user.id)
            : null;
        }
        if (args.period) updates.period = parsePeriod(args.period);
        if (args.carryoverWindow !== undefined) {
          updates.carryoverWindow = parseCarryoverWindow(args.carryoverWindow);
        }
        if (args.startDate) updates.startDate = args.startDate;
        if (args.endDate !== undefined) updates.endDate = args.endDate;

        const updated = (
          await db.update(budgets).set(updates).where(eq(budgets.id, budget.id)).returning()
        )[0];
        if (!updated) {
          throw new GraphQLError("Failed to update budget");
        }

        await addEvent({
          type: "updateBudget",
          payload: {
            id: budget.id,
            ...(updates.name !== undefined ? { name: updates.name } : {}),
            ...(updates.type !== undefined ? { type: updates.type } : {}),
            ...(updates.category !== undefined ? { category: updates.category } : {}),
            ...(updates.period !== undefined ? { period: updates.period } : {}),
            ...(updates.carryoverWindow !== undefined
              ? { carryoverWindow: updates.carryoverWindow }
              : {}),
            ...(updates.startDate !== undefined
              ? { startDate: updates.startDate.toISOString() }
              : {}),
            ...(updates.endDate !== undefined
              ? { endDate: updates.endDate ? updates.endDate.toISOString() : null }
              : {}),
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return updated;
      },
    }),
  );

  builder.mutationField("deleteBudget", (t) =>
    t.field({
      type: "String",
      args: {
        id: t.arg({ type: "String" }),
      },
      resolve: async (root, args, ctx) => {
        const budget = await getOwnedBudget(args.id, ctx.user.id);

        await db.delete(budgets).where(eq(budgets.id, budget.id));

        await addEvent({
          type: "deleteBudget",
          payload: { id: budget.id },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return budget.id;
      },
    }),
  );

  builder.mutationField("addBudgetLevel", (t) =>
    t.field({
      type: BudgetLevelSchema,
      args: {
        id: t.arg({ type: "String" }),
        budget: t.arg({ type: "String" }),
        amount: t.arg.float(),
        effectiveFrom: t.arg({ type: "Date" }),
      },
      resolve: async (root, args, ctx) => {
        const budget = await getOwnedBudget(args.budget, ctx.user.id);

        // One level per effective date: adding a level for a date that
        // already has one replaces it, keeping the date's row.
        const existing = (
          await db
            .select()
            .from(budgetLevels)
            .where(
              and(
                eq(budgetLevels.budget, budget.id),
                eq(budgetLevels.effectiveFrom, args.effectiveFrom),
              ),
            )
            .limit(1)
        )[0];

        const level = existing
          ? (
              await db
                .update(budgetLevels)
                .set({ amount: args.amount })
                .where(eq(budgetLevels.id, existing.id))
                .returning()
            )[0]
          : (
              await db
                .insert(budgetLevels)
                .values({
                  id: args.id,
                  user: ctx.user.id,
                  budget: budget.id,
                  amount: args.amount,
                  effectiveFrom: args.effectiveFrom,
                })
                .returning()
            )[0];
        if (!level) {
          throw new GraphQLError("Failed to save budget level");
        }

        await addEvent({
          type: "addBudgetLevel",
          payload: {
            id: level.id,
            budget: level.budget,
            amount: level.amount,
            effectiveFrom: level.effectiveFrom.toISOString(),
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return level;
      },
    }),
  );

  builder.mutationField("removeBudgetLevel", (t) =>
    t.field({
      type: "String",
      args: {
        id: t.arg({ type: "String" }),
      },
      resolve: async (root, args, ctx) => {
        const level = (
          await db
            .select()
            .from(budgetLevels)
            .where(
              and(eq(budgetLevels.user, ctx.user.id), like(budgetLevels.id, idPattern(args.id))),
            )
            .limit(1)
        )[0];
        if (!level) {
          throw new GraphQLError("Budget level not found");
        }

        await db.delete(budgetLevels).where(eq(budgetLevels.id, level.id));

        await addEvent({
          type: "removeBudgetLevel",
          payload: { id: level.id },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return level.id;
      },
    }),
  );

  builder.mutationField("setBudgetOverride", (t) =>
    t.field({
      type: BudgetOverrideSchema,
      args: {
        id: t.arg({ type: "String" }),
        budget: t.arg({ type: "String" }),
        periodStart: t.arg({ type: "Date" }),
        amount: t.arg.float(),
      },
      resolve: async (root, args, ctx) => {
        const budget = await getOwnedBudget(args.budget, ctx.user.id);

        // One override per period: setting one for a period that already
        // has one replaces it, keeping the period's row.
        const existing = (
          await db
            .select()
            .from(budgetOverrides)
            .where(
              and(
                eq(budgetOverrides.budget, budget.id),
                eq(budgetOverrides.periodStart, args.periodStart),
              ),
            )
            .limit(1)
        )[0];

        const override = existing
          ? (
              await db
                .update(budgetOverrides)
                .set({ amount: args.amount })
                .where(eq(budgetOverrides.id, existing.id))
                .returning()
            )[0]
          : (
              await db
                .insert(budgetOverrides)
                .values({
                  id: args.id,
                  user: ctx.user.id,
                  budget: budget.id,
                  periodStart: args.periodStart,
                  amount: args.amount,
                })
                .returning()
            )[0];
        if (!override) {
          throw new GraphQLError("Failed to save budget override");
        }

        await addEvent({
          type: "setBudgetOverride",
          payload: {
            id: override.id,
            budget: override.budget,
            periodStart: override.periodStart.toISOString(),
            amount: override.amount,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return override;
      },
    }),
  );

  builder.mutationField("removeBudgetOverride", (t) =>
    t.field({
      type: "String",
      args: {
        id: t.arg({ type: "String" }),
      },
      resolve: async (root, args, ctx) => {
        const override = (
          await db
            .select()
            .from(budgetOverrides)
            .where(
              and(
                eq(budgetOverrides.user, ctx.user.id),
                like(budgetOverrides.id, idPattern(args.id)),
              ),
            )
            .limit(1)
        )[0];
        if (!override) {
          throw new GraphQLError("Budget override not found");
        }

        await db.delete(budgetOverrides).where(eq(budgetOverrides.id, override.id));

        await addEvent({
          type: "removeBudgetOverride",
          payload: { id: override.id },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return override.id;
      },
    }),
  );

  builder.mutationField("addBudgetAdjustment", (t) =>
    t.field({
      type: BudgetAdjustmentSchema,
      args: {
        id: t.arg({ type: "String" }),
        budget: t.arg({ type: "String" }),
        date: t.arg({ type: "Date" }),
        delta: t.arg.float(),
        note: t.arg.string({ required: false }),
      },
      resolve: async (root, args, ctx) => {
        const budget = await getOwnedBudget(args.budget, ctx.user.id);

        const adjustment = (
          await db
            .insert(budgetAdjustments)
            .values({
              id: args.id,
              user: ctx.user.id,
              budget: budget.id,
              date: args.date,
              delta: args.delta,
              note: args.note ?? null,
            })
            .returning()
        )[0];
        if (!adjustment) {
          throw new GraphQLError("Failed to save budget adjustment");
        }

        await addEvent({
          type: "addBudgetAdjustment",
          payload: {
            id: adjustment.id,
            budget: adjustment.budget,
            date: adjustment.date.toISOString(),
            delta: adjustment.delta,
            note: adjustment.note,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return adjustment;
      },
    }),
  );

  builder.mutationField("removeBudgetAdjustment", (t) =>
    t.field({
      type: "String",
      args: {
        id: t.arg({ type: "String" }),
      },
      resolve: async (root, args, ctx) => {
        const adjustment = (
          await db
            .select()
            .from(budgetAdjustments)
            .where(
              and(
                eq(budgetAdjustments.user, ctx.user.id),
                like(budgetAdjustments.id, idPattern(args.id)),
              ),
            )
            .limit(1)
        )[0];
        if (!adjustment) {
          throw new GraphQLError("Budget adjustment not found");
        }

        await db.delete(budgetAdjustments).where(eq(budgetAdjustments.id, adjustment.id));

        await addEvent({
          type: "removeBudgetAdjustment",
          payload: { id: adjustment.id },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return adjustment.id;
      },
    }),
  );
};
