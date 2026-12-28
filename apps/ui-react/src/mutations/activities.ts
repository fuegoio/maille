import type {
  Activity,
  ActivityCategory,
  ActivitySubCategory,
  Transaction,
} from "@maille/core/activities";
import type {
  AddTransactionEvent,
  CreateActivityCategoryEvent,
  CreateActivityEvent,
  CreateActivitySubCategoryEvent,
  CreateHistoryEvent,
  DeleteActivityCategoryEvent,
  DeleteActivityEvent,
  DeleteActivitySubCategoryEvent,
  DeleteTransactionEvent,
  UpdateActivityCategoryEvent,
  UpdateActivityEvent,
  UpdateActivitySharing,
  UpdateActivitySubCategoryEvent,
  UpdateTransactionEvent,
} from "@maille/core/sync";

import { graphql } from "@/gql";

import type { MutationType } from "./type";

export const createActivityMutation = graphql(/* GraphQL */ `
  mutation CreateActivity(
    $category: String
    $date: Date!
    $description: String
    $id: String!
    $movement: ActivityMovementInput
    $name: String!
    $project: String
    $subcategory: String
    $transactions: [TransactionInput!]
    $templateId: String
    $amount: Float
  ) {
    createActivity(
      category: $category
      date: $date
      description: $description
      id: $id
      movement: $movement
      name: $name
      project: $project
      subcategory: $subcategory
      transactions: $transactions
      templateId: $templateId
      amount: $amount
    ) {
      id
      transactions {
        id
        fundMoves {
          id
        }
      }
    }
  }
`);

export const updateActivityMutation = graphql(/* GraphQL */ `
  mutation UpdateActivity(
    $id: String!
    $category: String
    $date: Date
    $description: String
    $name: String
    $project: String
    $subcategory: String
  ) {
    updateActivity(
      id: $id
      category: $category
      date: $date
      description: $description
      name: $name
      project: $project
      subcategory: $subcategory
    ) {
      id
    }
  }
`);

export const deleteActivityMutation = graphql(/* GraphQL */ `
  mutation DeleteActivity($id: String!) {
    deleteActivity(id: $id) {
      success
    }
  }
`);

export type CreateActivityMutation = MutationType<
  "createActivity",
  typeof createActivityMutation,
  undefined,
  [CreateActivityEvent, ...CreateHistoryEvent[]]
>;

export type UpdateActivityMutation = MutationType<
  "updateActivity",
  typeof updateActivityMutation,
  {
    id: string;
    name: string;
    description: string | null;
    date: string;
    category: string | null;
    subcategory: string | null;
    project: string | null;
  },
  [UpdateActivityEvent, ...CreateHistoryEvent[]]
>;

export type DeleteActivityMutation = MutationType<
  "deleteActivity",
  typeof deleteActivityMutation,
  Activity,
  [DeleteActivityEvent, ...CreateHistoryEvent[]]
>;

export const shareActivityMutation = graphql(/* GraphQL */ `
  mutation ShareActivity($id: String!, $userId: String!) {
    shareActivity(id: $id, userId: $userId) {
      user
      liability
      accounts {
        account
        amount
      }
    }
  }
`);

export type ShareActivityMutation = MutationType<
  "shareActivity",
  typeof shareActivityMutation,
  undefined,
  [UpdateActivitySharing]
>;

export const addTransactionMutation = graphql(/* GraphQL */ `
  mutation AddTransaction(
    $activityId: String!
    $id: String!
    $amount: Float!
    $fromAccount: String!
    $fromAsset: String
    $fromCounterparty: String
    $fromInvestment: String
    $fromQuantity: Float
    $toAccount: String!
    $toAsset: String
    $toCounterparty: String
    $toInvestment: String
    $toQuantity: Float
    $fundMoves: [FundMoveInput!]
  ) {
    addTransaction(
      activityId: $activityId
      id: $id
      amount: $amount
      fromAccount: $fromAccount
      fromAsset: $fromAsset
      fromCounterparty: $fromCounterparty
      fromInvestment: $fromInvestment
      fromQuantity: $fromQuantity
      toAccount: $toAccount
      toAsset: $toAsset
      toCounterparty: $toCounterparty
      toInvestment: $toInvestment
      toQuantity: $toQuantity
      fundMoves: $fundMoves
    ) {
      id
    }
  }
`);

export const updateTransactionMutation = graphql(/* GraphQL */ `
  mutation UpdateTransaction(
    $activityId: String!
    $id: String!
    $amount: Float
    $fromAccount: String
    $fromAsset: String
    $fromCounterparty: String
    $fromInvestment: String
    $fromQuantity: Float
    $toAccount: String
    $toAsset: String
    $toCounterparty: String
    $toInvestment: String
    $toQuantity: Float
    $fundMoves: [FundMoveInput!]
  ) {
    updateTransaction(
      activityId: $activityId
      id: $id
      amount: $amount
      fromAccount: $fromAccount
      fromAsset: $fromAsset
      fromCounterparty: $fromCounterparty
      fromInvestment: $fromInvestment
      fromQuantity: $fromQuantity
      toAccount: $toAccount
      toAsset: $toAsset
      toCounterparty: $toCounterparty
      toInvestment: $toInvestment
      toQuantity: $toQuantity
      fundMoves: $fundMoves
    ) {
      id
    }
  }
`);

export const deleteTransactionMutation = graphql(/* GraphQL */ `
  mutation DeleteTransaction($activityId: String!, $id: String!) {
    deleteTransaction(activityId: $activityId, id: $id) {
      success
    }
  }
`);

export type AddTransactionMutation = MutationType<
  "addTransaction",
  typeof addTransactionMutation,
  undefined,
  [AddTransactionEvent, ...CreateHistoryEvent[]]
>;

export type UpdateTransactionMutation = MutationType<
  "updateTransaction",
  typeof updateTransactionMutation,
  {
    id: string;
    amount: number;
    fromAccount: string;
    toAccount: string;
  },
  [UpdateTransactionEvent, ...CreateHistoryEvent[]]
>;

export type DeleteTransactionMutation = MutationType<
  "deleteTransaction",
  typeof deleteTransactionMutation,
  Transaction,
  [DeleteTransactionEvent, ...CreateHistoryEvent[]]
>;

export const createActivityCategoryMutation = graphql(/* GraphQL */ `
  mutation CreateActivityCategory(
    $id: String!
    $name: String!
    $emoji: String
    $color: String
  ) {
    createActivityCategory(id: $id, name: $name, emoji: $emoji, color: $color) {
      id
    }
  }
`);

export const updateActivityCategoryMutation = graphql(/* GraphQL */ `
  mutation UpdateActivityCategory(
    $id: String!
    $name: String!
    $emoji: String
    $color: String
  ) {
    updateActivityCategory(id: $id, name: $name, emoji: $emoji, color: $color) {
      id
    }
  }
`);

export const deleteActivityCategoryMutation = graphql(/* GraphQL */ `
  mutation DeleteActivityCategory($id: String!) {
    deleteActivityCategory(id: $id) {
      success
    }
  }
`);

export const createActivitySubCategoryMutation = graphql(/* GraphQL */ `
  mutation CreateActivitySubCategory(
    $id: String!
    $name: String!
    $category: String!
    $emoji: String
    $color: String
  ) {
    createActivitySubCategory(
      id: $id
      name: $name
      category: $category
      emoji: $emoji
      color: $color
    ) {
      id
    }
  }
`);

export const updateActivitySubCategoryMutation = graphql(/* GraphQL */ `
  mutation UpdateActivitySubCategory(
    $id: String!
    $name: String!
    $emoji: String
    $color: String
  ) {
    updateActivitySubCategory(
      id: $id
      name: $name
      emoji: $emoji
      color: $color
    ) {
      id
    }
  }
`);

export const deleteActivitySubCategoryMutation = graphql(/* GraphQL */ `
  mutation DeleteActivitySubCategory($id: String!) {
    deleteActivitySubCategory(id: $id) {
      success
    }
  }
`);

export type CreateActivityCategoryMutation = MutationType<
  "createActivityCategory",
  typeof createActivityCategoryMutation,
  undefined,
  [CreateActivityCategoryEvent]
>;

export type UpdateActivityCategoryMutation = MutationType<
  "updateActivityCategory",
  typeof updateActivityCategoryMutation,
  {
    id: string;
    name: string;
    emoji?: string | null;
    color?: string | null;
  },
  [UpdateActivityCategoryEvent]
>;

export type DeleteActivityCategoryMutation = MutationType<
  "deleteActivityCategory",
  typeof deleteActivityCategoryMutation,
  {
    category: ActivityCategory;
    activities: string[];
    activitiesSubcategories: Record<string, string>;
  },
  [DeleteActivityCategoryEvent]
>;

export type CreateActivitySubCategoryMutation = MutationType<
  "createActivitySubCategory",
  typeof createActivitySubCategoryMutation,
  undefined,
  [CreateActivitySubCategoryEvent]
>;

export type UpdateActivitySubCategoryMutation = MutationType<
  "updateActivitySubCategory",
  typeof updateActivitySubCategoryMutation,
  {
    id: string;
    name: string;
    emoji?: string | null;
    color?: string | null;
  },
  [UpdateActivitySubCategoryEvent]
>;

export type DeleteActivitySubCategoryMutation = MutationType<
  "deleteActivitySubCategory",
  typeof deleteActivitySubCategoryMutation,
  { subcategory: ActivitySubCategory; activities: string[] },
  [DeleteActivitySubCategoryEvent]
>;

export type ActivityMutation =
  | CreateActivityMutation
  | UpdateActivityMutation
  | DeleteActivityMutation
  | ShareActivityMutation
  | AddTransactionMutation
  | UpdateTransactionMutation
  | DeleteTransactionMutation
  | CreateActivityCategoryMutation
  | UpdateActivityCategoryMutation
  | DeleteActivityCategoryMutation
  | CreateActivitySubCategoryMutation
  | UpdateActivitySubCategoryMutation
  | DeleteActivitySubCategoryMutation;
