import type {
  CreateBudgetEvent,
  DeleteBudgetEvent,
  UpdateBudgetEvent,
  AddBudgetLevelEvent,
  RemoveBudgetLevelEvent,
  SetBudgetOverrideEvent,
  RemoveBudgetOverrideEvent,
  AddBudgetAdjustmentEvent,
  RemoveBudgetAdjustmentEvent,
} from "@maille/core/sync";

import { graphql } from "@/gql";

import type { MutationType } from "./type";

export const createBudgetMutation = graphql(/* GraphQL */ `
  mutation CreateBudget(
    $id: String!
    $name: String
    $type: String!
    $category: String
    $period: String!
    $carryoverWindow: Int
    $startDate: Date!
    $endDate: Date
  ) {
    createBudget(
      id: $id
      name: $name
      type: $type
      category: $category
      period: $period
      carryoverWindow: $carryoverWindow
      startDate: $startDate
      endDate: $endDate
    ) {
      id
    }
  }
`);

export const updateBudgetMutation = graphql(/* GraphQL */ `
  mutation UpdateBudget(
    $id: String!
    $name: String
    $type: String
    $category: String
    $period: String
    $carryoverWindow: Int
    $startDate: Date
    $endDate: Date
  ) {
    updateBudget(
      id: $id
      name: $name
      type: $type
      category: $category
      period: $period
      carryoverWindow: $carryoverWindow
      startDate: $startDate
      endDate: $endDate
    ) {
      id
    }
  }
`);

export const deleteBudgetMutation = graphql(/* GraphQL */ `
  mutation DeleteBudget($id: String!) {
    deleteBudget(id: $id)
  }
`);

export const addBudgetLevelMutation = graphql(/* GraphQL */ `
  mutation AddBudgetLevel(
    $id: String!
    $budget: String!
    $amount: Float!
    $effectiveFrom: Date!
  ) {
    addBudgetLevel(
      id: $id
      budget: $budget
      amount: $amount
      effectiveFrom: $effectiveFrom
    ) {
      id
    }
  }
`);

export const removeBudgetLevelMutation = graphql(/* GraphQL */ `
  mutation RemoveBudgetLevel($id: String!) {
    removeBudgetLevel(id: $id)
  }
`);

export const setBudgetOverrideMutation = graphql(/* GraphQL */ `
  mutation SetBudgetOverride(
    $id: String!
    $budget: String!
    $periodStart: Date!
    $amount: Float!
  ) {
    setBudgetOverride(
      id: $id
      budget: $budget
      periodStart: $periodStart
      amount: $amount
    ) {
      id
    }
  }
`);

export const removeBudgetOverrideMutation = graphql(/* GraphQL */ `
  mutation RemoveBudgetOverride($id: String!) {
    removeBudgetOverride(id: $id)
  }
`);

export const addBudgetAdjustmentMutation = graphql(/* GraphQL */ `
  mutation AddBudgetAdjustment(
    $id: String!
    $budget: String!
    $date: Date!
    $delta: Float!
    $note: String
  ) {
    addBudgetAdjustment(
      id: $id
      budget: $budget
      date: $date
      delta: $delta
      note: $note
    ) {
      id
    }
  }
`);

export const removeBudgetAdjustmentMutation = graphql(/* GraphQL */ `
  mutation RemoveBudgetAdjustment($id: String!) {
    removeBudgetAdjustment(id: $id)
  }
`);

export type CreateBudgetMutation = MutationType<
  "createBudget",
  typeof createBudgetMutation,
  undefined,
  [CreateBudgetEvent]
>;

export type UpdateBudgetMutation = MutationType<
  "updateBudget",
  typeof updateBudgetMutation,
  unknown,
  [UpdateBudgetEvent]
>;

export type DeleteBudgetMutation = MutationType<
  "deleteBudget",
  typeof deleteBudgetMutation,
  unknown,
  [DeleteBudgetEvent]
>;

export type AddBudgetLevelMutation = MutationType<
  "addBudgetLevel",
  typeof addBudgetLevelMutation,
  unknown,
  [AddBudgetLevelEvent]
>;

export type RemoveBudgetLevelMutation = MutationType<
  "removeBudgetLevel",
  typeof removeBudgetLevelMutation,
  unknown,
  [RemoveBudgetLevelEvent]
>;

export type SetBudgetOverrideMutation = MutationType<
  "setBudgetOverride",
  typeof setBudgetOverrideMutation,
  unknown,
  [SetBudgetOverrideEvent]
>;

export type RemoveBudgetOverrideMutation = MutationType<
  "removeBudgetOverride",
  typeof removeBudgetOverrideMutation,
  unknown,
  [RemoveBudgetOverrideEvent]
>;

export type AddBudgetAdjustmentMutation = MutationType<
  "addBudgetAdjustment",
  typeof addBudgetAdjustmentMutation,
  unknown,
  [AddBudgetAdjustmentEvent]
>;

export type RemoveBudgetAdjustmentMutation = MutationType<
  "removeBudgetAdjustment",
  typeof removeBudgetAdjustmentMutation,
  unknown,
  [RemoveBudgetAdjustmentEvent]
>;

export type BudgetMutation =
  | CreateBudgetMutation
  | UpdateBudgetMutation
  | DeleteBudgetMutation
  | AddBudgetLevelMutation
  | RemoveBudgetLevelMutation
  | SetBudgetOverrideMutation
  | RemoveBudgetOverrideMutation
  | AddBudgetAdjustmentMutation
  | RemoveBudgetAdjustmentMutation;
