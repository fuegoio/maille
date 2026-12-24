import type { Activity, Transaction } from "@maille/core/activities";
import type {
  AddTransactionEvent,
  CreateHistoryEvent,
  CreateTransactionTemplateEvent,
  DeleteTransactionEvent,
  DeleteTransactionTemplateEvent,
  UpdateTransactionTemplateEvent,
} from "@maille/core/sync";
import type { TransactionTemplate } from "@maille/core/transactions";

import { graphql } from "@/gql";

import type { MutationType } from "../type";

export const createTransactionTemplateMutation = graphql(/* GraphQL */ `
  mutation CreateTransactionTemplate(
    $id: String!
    $name: String!
    $transactions: [TransactionTemplateTransactionInput!]!
  ) {
    createTransactionTemplate(
      id: $id
      name: $name
      transactions: $transactions
    ) {
      id
    }
  }
`);

export const updateTransactionTemplateMutation = graphql(/* GraphQL */ `
  mutation UpdateTransactionTemplate(
    $id: String!
    $name: String
    $transactions: [TransactionTemplateTransactionInput!]
  ) {
    updateTransactionTemplate(
      id: $id
      name: $name
      transactions: $transactions
    ) {
      id
    }
  }
`);

export const deleteTransactionTemplateMutation = graphql(/* GraphQL */ `
  mutation DeleteTransactionTemplate($id: String!) {
    deleteTransactionTemplate(id: $id)
  }
`);

export const applyTransactionTemplateMutation = graphql(/* GraphQL */ `
  mutation ApplyTransactionTemplate(
    $activityId: String!
    $templateId: String!
    $amount: Float
  ) {
    applyTransactionTemplate(
      activityId: $activityId
      templateId: $templateId
      amount: $amount
    ) {
      id
      fundMoves {
        id
      }
    }
  }
`);

export type CreateTransactionTemplateMutation = MutationType<
  "createTransactionTemplate",
  typeof createTransactionTemplateMutation,
  undefined,
  [CreateTransactionTemplateEvent]
>;

export type UpdateTransactionTemplateMutation = MutationType<
  "updateTransactionTemplate",
  typeof updateTransactionTemplateMutation,
  TransactionTemplate,
  [UpdateTransactionTemplateEvent]
>;

export type DeleteTransactionTemplateMutation = MutationType<
  "deleteTransactionTemplate",
  typeof deleteTransactionTemplateMutation,
  TransactionTemplate,
  [DeleteTransactionTemplateEvent]
>;

export type ApplyTransactionTemplateMutation = MutationType<
  "applyTransactionTemplate",
  typeof applyTransactionTemplateMutation,
  {
    activityId: string;
    transactions: Transaction[];
    history: Activity["history"];
  },
  Array<AddTransactionEvent | DeleteTransactionEvent | CreateHistoryEvent>
>;

export type TransactionTemplateCrudMutation =
  | CreateTransactionTemplateMutation
  | UpdateTransactionTemplateMutation
  | DeleteTransactionTemplateMutation;

export type TransactionTemplateMutation =
  | TransactionTemplateCrudMutation
  | ApplyTransactionTemplateMutation;
