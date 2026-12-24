import type { TransactionTemplate } from "@maille/core/activities";
import type { SyncEvent } from "@maille/core/sync";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Mutation } from "@/mutations";

import { storage } from "./storage";

interface TemplatesState {
  templates: TransactionTemplate[];
  setTemplates: (templates: TransactionTemplate[]) => void;
  getTemplateById: (templateId: string) => TransactionTemplate | undefined;
  getTemplates: () => TransactionTemplate[];
  handleEvent: (event: SyncEvent) => void;
  handleMutationSuccess: (mutation: Mutation) => void;
  handleMutationError: (mutation: Mutation) => void;
}

export const useTemplates = create<TemplatesState>()(
  persist(
    (set, get) => ({
      templates: [],

      setTemplates: (templates) => set({ templates }),

      getTemplateById: (templateId) =>
        get().templates.find((template) => template.id === templateId),

      getTemplates: () => get().templates,

      handleEvent: (event) => {
        if (event.type === "createTransactionTemplate") {
          if (
            get().templates.some((template) => template.id === event.payload.id)
          ) {
            return;
          }
          set({ templates: [...get().templates, event.payload] });
        } else if (event.type === "updateTransactionTemplate") {
          set({
            templates: get().templates.map((template) =>
              template.id === event.payload.id
                ? {
                    ...template,
                    name: event.payload.name ?? template.name,
                    transactions:
                      event.payload.transactions ?? template.transactions,
                    updatedAt: event.payload.updatedAt ?? template.updatedAt,
                  }
                : template,
            ),
          });
        } else if (event.type === "deleteTransactionTemplate") {
          set({
            templates: get().templates.filter(
              (template) => template.id !== event.payload.id,
            ),
          });
        }
      },

      handleMutationSuccess: () => {},

      handleMutationError: (mutation) => {
        if (mutation.name === "createTransactionTemplate") {
          set({
            templates: get().templates.filter(
              (template) => template.id !== mutation.variables.id,
            ),
          });
        } else if (mutation.name === "updateTransactionTemplate") {
          const rollback = mutation.rollbackData;
          set({
            templates: get().templates.map((template) =>
              template.id === mutation.variables.id ? rollback : template,
            ),
          });
        } else if (mutation.name === "deleteTransactionTemplate") {
          const rollback = mutation.rollbackData;
          if (get().templates.some((template) => template.id === rollback.id)) {
            return;
          }
          set({ templates: [...get().templates, rollback] });
        }
      },
    }),
    {
      name: "transaction-templates-v2",
      storage,
    },
  ),
);
