import type {
  CreateTransactionTemplateEvent,
  DeleteTransactionTemplateEvent,
  SyncEvent,
  UpdateTransactionTemplateEvent,
} from "@maille/core/sync";
import type { TransactionTemplate } from "@maille/core/transactions";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Mutation } from "@/mutations";
import type { TransactionTemplateCrudMutation } from "@/mutations/transactions/templates";

import { storage } from "../storage";

type TemplateEvent =
  | Pick<CreateTransactionTemplateEvent, "type" | "payload">
  | Pick<UpdateTransactionTemplateEvent, "type" | "payload">
  | Pick<DeleteTransactionTemplateEvent, "type" | "payload">;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type PendingTemplateMutation = DistributiveOmit<
  TransactionTemplateCrudMutation,
  "mutation"
> & { mutationId: string };

const applyTemplateEvent = (
  templates: TransactionTemplate[],
  event: TemplateEvent,
): TransactionTemplate[] => {
  if (event.type === "createTransactionTemplate") {
    if (templates.some((template) => template.id === event.payload.id)) {
      return templates;
    }
    return [...templates, event.payload];
  }
  if (event.type === "updateTransactionTemplate") {
    return templates.map((template) =>
      template.id === event.payload.id
        ? {
            ...template,
            name: event.payload.name ?? template.name,
            transactions: event.payload.transactions ?? template.transactions,
            updatedAt: event.payload.updatedAt ?? template.updatedAt,
          }
        : template,
    );
  }
  return templates.filter((template) => template.id !== event.payload.id);
};

const replayPendingMutations = (
  templates: TransactionTemplate[],
  pendingMutations: PendingTemplateMutation[],
) => {
  let reconciled = templates;
  for (const mutation of pendingMutations) {
    for (const event of mutation.events) {
      reconciled = applyTemplateEvent(reconciled, event);
    }
  }
  return reconciled;
};

const withoutMutation = (
  pendingMutations: PendingTemplateMutation[],
  mutation: Mutation,
) =>
  mutation.mutationId
    ? pendingMutations.filter(
        (pending) => pending.mutationId !== mutation.mutationId,
      )
    : pendingMutations;

const restoreTemplate = (
  templates: TransactionTemplate[],
  rollback: TransactionTemplate,
) =>
  [
    ...templates.filter((template) => template.id !== rollback.id),
    rollback,
  ].sort(
    (a, b) =>
      (a.createdAt ? Date.parse(a.createdAt) : 0) -
      (b.createdAt ? Date.parse(b.createdAt) : 0),
  );

interface TemplatesState {
  templates: TransactionTemplate[];
  pendingMutations: PendingTemplateMutation[];
  setTemplates: (templates: TransactionTemplate[]) => void;
  getTemplateById: (templateId: string) => TransactionTemplate | undefined;
  getTemplates: () => TransactionTemplate[];
  handleEvent: (event: SyncEvent) => void;
  handleMutationPending: (mutation: TransactionTemplateCrudMutation) => void;
  handleMutationSuccess: (mutation: Mutation) => void;
  handleMutationError: (mutation: Mutation) => void;
}

export const useTemplates = create<TemplatesState>()(
  persist(
    (set, get) => ({
      templates: [],
      pendingMutations: [],

      setTemplates: (templates) =>
        set({
          templates: replayPendingMutations(templates, get().pendingMutations),
        }),

      getTemplateById: (templateId) =>
        get().templates.find((template) => template.id === templateId),

      getTemplates: () => get().templates,

      handleEvent: (event) => {
        if (
          event.type === "createTransactionTemplate" ||
          event.type === "updateTransactionTemplate" ||
          event.type === "deleteTransactionTemplate"
        ) {
          set({
            templates: applyTemplateEvent(get().templates, event),
          });
        }
      },

      handleMutationPending: (mutation) => {
        if (!mutation.mutationId) return;
        const { mutation: _document, ...pending } = mutation;
        set({
          pendingMutations: [
            ...get().pendingMutations,
            { ...pending, mutationId: mutation.mutationId },
          ],
        });
      },

      handleMutationSuccess: (mutation) => {
        if (
          mutation.name !== "createTransactionTemplate" &&
          mutation.name !== "updateTransactionTemplate" &&
          mutation.name !== "deleteTransactionTemplate"
        ) {
          return;
        }
        set({
          pendingMutations: withoutMutation(get().pendingMutations, mutation),
        });
      },

      handleMutationError: (mutation) => {
        if (
          mutation.name !== "createTransactionTemplate" &&
          mutation.name !== "updateTransactionTemplate" &&
          mutation.name !== "deleteTransactionTemplate"
        ) {
          return;
        }
        const pendingMutations = withoutMutation(
          get().pendingMutations,
          mutation,
        );
        let templates = get().templates;
        if (mutation.name === "createTransactionTemplate") {
          templates = templates.filter(
            (template) => template.id !== mutation.variables.id,
          );
        } else if (mutation.name === "updateTransactionTemplate") {
          templates = templates.map((template) =>
            template.id === mutation.variables.id
              ? mutation.rollbackData
              : template,
          );
        } else {
          templates = restoreTemplate(templates, mutation.rollbackData);
        }
        set({
          templates: replayPendingMutations(templates, pendingMutations),
          pendingMutations,
        });
      },
    }),
    {
      name: "transaction-templates-v2",
      storage,
      partialize: (state) => ({
        templates: state.templates,
        pendingMutations: state.pendingMutations,
      }),
    },
  ),
);
