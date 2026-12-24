import type { Activity, Transaction } from "@maille/core/activities";

import {
  scaleTransactionTemplateTransactions,
  type TransactionTemplate,
  type TransactionTemplateTransaction,
} from "@maille/core/transactions";

import { applyTemplateHistoryEvents } from "@/lib/history-events";
import {
  applyTransactionTemplateMutation,
  createTransactionTemplateMutation,
  deleteTransactionTemplateMutation,
  updateTransactionTemplateMutation,
  type TransactionTemplateCrudMutation,
} from "@/mutations/transactions/templates";
import { useSync } from "@/stores/sync";
import { useTemplates } from "@/stores/transactions/templates";

export function useTemplateMutations() {
  const mutate = useSync((state) => state.mutate);
  const queueTemplateMutation = (mutation: TransactionTemplateCrudMutation) => {
    useTemplates.getState().handleMutationPending(mutation);
    mutate(mutation);
  };

  const createTemplate = (input: {
    name: string;
    transactions: TransactionTemplateTransaction[];
  }) => {
    const now = new Date().toISOString();
    const template: TransactionTemplate = {
      id: crypto.randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    queueTemplateMutation({
      mutationId: crypto.randomUUID(),
      name: "createTransactionTemplate",
      mutation: createTransactionTemplateMutation,
      variables: {
        id: template.id,
        name: template.name,
        transactions: template.transactions,
      },
      rollbackData: undefined,
      events: [{ type: "createTransactionTemplate", payload: template }],
    });
    return template;
  };

  const updateTemplate = (
    template: TransactionTemplate,
    update: {
      name?: string;
      transactions?: TransactionTemplateTransaction[];
    },
  ) => {
    queueTemplateMutation({
      mutationId: crypto.randomUUID(),
      name: "updateTransactionTemplate",
      mutation: updateTransactionTemplateMutation,
      variables: { id: template.id, ...update },
      rollbackData: template,
      events: [
        {
          type: "updateTransactionTemplate",
          payload: {
            id: template.id,
            ...update,
            updatedAt: new Date().toISOString(),
          },
        },
      ],
    });
  };

  const deleteTemplate = (template: TransactionTemplate) => {
    queueTemplateMutation({
      mutationId: crypto.randomUUID(),
      name: "deleteTransactionTemplate",
      mutation: deleteTransactionTemplateMutation,
      variables: { id: template.id },
      rollbackData: template,
      events: [
        {
          type: "deleteTransactionTemplate",
          payload: { id: template.id },
        },
      ],
    });
  };

  const applyTemplate = (
    activity: Activity,
    template: TransactionTemplate,
    baseAmount: number,
  ) => {
    const newTransactions: Transaction[] = scaleTransactionTemplateTransactions(
      template.transactions,
      baseAmount,
    ).map((transaction) => {
      const id = crypto.randomUUID();
      return {
        ...transaction,
        id,
        fundMoves: (transaction.fundMoves ?? []).map((move) => ({
          ...move,
          id: crypto.randomUUID(),
          date: activity.date,
          transaction: id,
        })),
      };
    });
    const historyEvents = applyTemplateHistoryEvents(
      activity,
      activity.transactions,
      newTransactions,
    );

    mutate({
      name: "applyTransactionTemplate",
      mutation: applyTransactionTemplateMutation,
      variables: {
        activityId: activity.id,
        templateId: template.id,
        amount: baseAmount,
      },
      rollbackData: {
        activityId: activity.id,
        transactions: activity.transactions,
        history: activity.history,
      },
      events: [
        ...activity.transactions.map((transaction) => ({
          type: "deleteTransaction" as const,
          payload: { activityId: activity.id, id: transaction.id },
        })),
        ...newTransactions.map((transaction) => ({
          type: "addTransaction" as const,
          payload: {
            activityId: activity.id,
            ...transaction,
            fundMoves: (transaction.fundMoves ?? []).map((move) => ({
              ...move,
              date: move.date.toISOString(),
            })),
          },
        })),
        ...historyEvents,
      ],
    });

    return newTransactions;
  };

  return { createTemplate, updateTemplate, deleteTemplate, applyTemplate };
}
