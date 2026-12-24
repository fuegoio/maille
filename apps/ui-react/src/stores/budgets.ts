import type {
  Budget,
  BudgetAdjustment,
  BudgetLevel,
  BudgetOverride,
} from "@maille/core/budgets";
import type { SyncEvent } from "@maille/core/sync";

import { ActivityType } from "@maille/core/activities";
import { budgetPeriodKey } from "@maille/core/budgets";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Mutation } from "@/mutations";

import { parseGraphQLDate } from "@/lib/date";

import { storage } from "./storage";

/** A budget with its levels, overrides and adjustments loaded. */
export type BudgetDetails = Budget & {
  levels: BudgetLevel[];
  overrides: BudgetOverride[];
  adjustments: BudgetAdjustment[];
};

interface BudgetsState {
  budgets: BudgetDetails[];

  getBudgetById: (budgetId: string) => BudgetDetails | undefined;
  setBudgets: (budgets: BudgetDetails[]) => void;

  addBudget: (budget: BudgetDetails) => void;
  updateBudget: (budgetId: string, update: Partial<Omit<Budget, "id">>) => void;
  deleteBudget: (budgetId: string) => void;
  restoreBudget: (budget: BudgetDetails) => void;

  upsertLevel: (level: BudgetLevel) => void;
  removeLevel: (levelId: string) => void;
  upsertOverride: (override: BudgetOverride) => void;
  removeOverride: (overrideId: string) => void;
  addAdjustment: (adjustment: BudgetAdjustment) => void;
  removeAdjustment: (adjustmentId: string) => void;

  handleEvent: (event: SyncEvent) => void;
  handleMutationSuccess: (event: Mutation) => void;
  handleMutationError: (event: Mutation) => void;
}

export const useBudgets = create<BudgetsState>()(
  persist(
    (set, get) => ({
      budgets: [],

      getBudgetById: (budgetId) => get().budgets.find((b) => b.id === budgetId),

      setBudgets: (budgets) => set({ budgets }),

      addBudget: (budget) => {
        if (get().budgets.some((b) => b.id === budget.id)) return;
        set((state) => ({ budgets: [...state.budgets, budget] }));
      },

      updateBudget: (budgetId, update) => {
        set((state) => ({
          budgets: state.budgets.map((budget) =>
            budget.id === budgetId ? { ...budget, ...update } : budget,
          ),
        }));
      },

      deleteBudget: (budgetId) => {
        set((state) => ({
          budgets: state.budgets.filter((b) => b.id !== budgetId),
        }));
      },

      restoreBudget: (budget) => {
        set((state) => ({
          budgets: [...state.budgets.filter((b) => b.id !== budget.id), budget],
        }));
      },

      upsertLevel: (level) => {
        set((state) => ({
          budgets: state.budgets.map((budget) => {
            if (budget.id !== level.budget) return budget;
            const key = budgetPeriodKey(level.effectiveFrom);
            const others = budget.levels.filter(
              (l) =>
                l.id !== level.id && budgetPeriodKey(l.effectiveFrom) !== key,
            );
            return { ...budget, levels: [...others, level] };
          }),
        }));
      },

      removeLevel: (levelId) => {
        set((state) => ({
          budgets: state.budgets.map((budget) => ({
            ...budget,
            levels: budget.levels.filter((l) => l.id !== levelId),
          })),
        }));
      },

      upsertOverride: (override) => {
        set((state) => ({
          budgets: state.budgets.map((budget) => {
            if (budget.id !== override.budget) return budget;
            const key = budgetPeriodKey(override.periodStart);
            const others = budget.overrides.filter(
              (o) =>
                o.id !== override.id && budgetPeriodKey(o.periodStart) !== key,
            );
            return { ...budget, overrides: [...others, override] };
          }),
        }));
      },

      removeOverride: (overrideId) => {
        set((state) => ({
          budgets: state.budgets.map((budget) => ({
            ...budget,
            overrides: budget.overrides.filter((o) => o.id !== overrideId),
          })),
        }));
      },

      addAdjustment: (adjustment) => {
        set((state) => ({
          budgets: state.budgets.map((budget) =>
            budget.id === adjustment.budget
              ? {
                  ...budget,
                  adjustments: [
                    ...budget.adjustments.filter((a) => a.id !== adjustment.id),
                    adjustment,
                  ],
                }
              : budget,
          ),
        }));
      },

      removeAdjustment: (adjustmentId) => {
        set((state) => ({
          budgets: state.budgets.map((budget) => ({
            ...budget,
            adjustments: budget.adjustments.filter(
              (a) => a.id !== adjustmentId,
            ),
          })),
        }));
      },

      handleEvent: (event) => {
        switch (event.type) {
          case "createBudget": {
            const payload = event.payload;
            get().addBudget({
              id: payload.id,
              name: payload.name,
              target: { type: payload.type, category: payload.category },
              period: payload.period,
              carryoverWindow: payload.carryoverWindow,
              startDate: parseGraphQLDate(payload.startDate),
              endDate: payload.endDate
                ? parseGraphQLDate(payload.endDate)
                : null,
              levels: [],
              overrides: [],
              adjustments: [],
            });
            break;
          }
          case "updateBudget": {
            const payload = event.payload;
            const existing = get().getBudgetById(payload.id);
            const target =
              payload.type !== undefined || payload.category !== undefined
                ? {
                    type:
                      payload.type ??
                      existing?.target.type ??
                      ActivityType.EXPENSE,
                    category:
                      payload.category !== undefined
                        ? payload.category
                        : (existing?.target.category ?? null),
                  }
                : undefined;
            get().updateBudget(payload.id, {
              ...(payload.name !== undefined ? { name: payload.name } : {}),
              ...(target ? { target } : {}),
              ...(payload.period !== undefined
                ? { period: payload.period }
                : {}),
              ...(payload.carryoverWindow !== undefined
                ? { carryoverWindow: payload.carryoverWindow }
                : {}),
              ...(payload.startDate !== undefined
                ? { startDate: parseGraphQLDate(payload.startDate) }
                : {}),
              ...(payload.endDate !== undefined
                ? {
                    endDate: payload.endDate
                      ? parseGraphQLDate(payload.endDate)
                      : null,
                  }
                : {}),
            });
            break;
          }
          case "deleteBudget":
            get().deleteBudget(event.payload.id);
            break;
          case "addBudgetLevel":
            get().upsertLevel({
              id: event.payload.id,
              budget: event.payload.budget,
              amount: event.payload.amount,
              effectiveFrom: parseGraphQLDate(event.payload.effectiveFrom),
            });
            break;
          case "removeBudgetLevel":
            get().removeLevel(event.payload.id);
            break;
          case "setBudgetOverride":
            get().upsertOverride({
              id: event.payload.id,
              budget: event.payload.budget,
              periodStart: parseGraphQLDate(event.payload.periodStart),
              amount: event.payload.amount,
            });
            break;
          case "removeBudgetOverride":
            get().removeOverride(event.payload.id);
            break;
          case "addBudgetAdjustment":
            get().addAdjustment({
              id: event.payload.id,
              budget: event.payload.budget,
              date: parseGraphQLDate(event.payload.date),
              delta: event.payload.delta,
              note: event.payload.note,
            });
            break;
          case "removeBudgetAdjustment":
            get().removeAdjustment(event.payload.id);
            break;
        }
      },

      handleMutationSuccess: () => {},

      handleMutationError: (event) => {
        const state = get();
        switch (event.name) {
          case "createBudget":
            state.deleteBudget(event.variables.id);
            break;
          case "updateBudget":
          case "deleteBudget":
            if (event.rollbackData) {
              state.restoreBudget(event.rollbackData as BudgetDetails);
            }
            break;
          case "addBudgetLevel": {
            const rollback = event.rollbackData as {
              previous: BudgetLevel | null;
            };
            if (rollback?.previous) {
              state.upsertLevel(rollback.previous);
            } else {
              const budget = state.getBudgetById(event.variables.budget);
              const key = budgetPeriodKey(
                parseGraphQLDate(event.variables.effectiveFrom),
              );
              const created = budget?.levels.find(
                (l) => budgetPeriodKey(l.effectiveFrom) === key,
              );
              if (created) state.removeLevel(created.id);
            }
            break;
          }
          case "removeBudgetLevel":
            if (event.rollbackData) {
              state.upsertLevel(event.rollbackData as BudgetLevel);
            }
            break;
          case "setBudgetOverride": {
            const rollback = event.rollbackData as {
              previous: BudgetOverride | null;
            };
            if (rollback?.previous) {
              state.upsertOverride(rollback.previous);
            } else {
              const budget = state.getBudgetById(event.variables.budget);
              const key = budgetPeriodKey(
                parseGraphQLDate(event.variables.periodStart),
              );
              const created = budget?.overrides.find(
                (o) => budgetPeriodKey(o.periodStart) === key,
              );
              if (created) state.removeOverride(created.id);
            }
            break;
          }
          case "removeBudgetOverride":
            if (event.rollbackData) {
              state.upsertOverride(event.rollbackData as BudgetOverride);
            }
            break;
          case "addBudgetAdjustment":
            state.removeAdjustment(event.variables.id);
            break;
          case "removeBudgetAdjustment":
            if (event.rollbackData) {
              state.addAdjustment(event.rollbackData as BudgetAdjustment);
            }
            break;
        }
      },
    }),
    {
      name: "budgets",
      storage,
    },
  ),
);
