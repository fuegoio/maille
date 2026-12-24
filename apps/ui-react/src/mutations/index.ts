import type { AccountMutation } from "./accounts";
import type { ActivityMutation } from "./activities";
import type { AssetMutation } from "./assets";
import type { BudgetMutation } from "./budgets";
import type { ContactMutation } from "./contacts";
import type { CounterpartyMutation } from "./counterparties";
import type { AssetDepreciationMutation } from "./depreciations";
import type { FundMutation } from "./funds";
import type { InvestmentMutation } from "./investments";
import type { MovementMutation } from "./movements";
import type { ProjectMutation } from "./projects";
import type { TransactionTemplateMutation } from "./transactions/templates";
import type { ViewMutation } from "./views";

export type Mutation =
  | ActivityMutation
  | MovementMutation
  | ProjectMutation
  | AccountMutation
  | AssetMutation
  | AssetDepreciationMutation
  | CounterpartyMutation
  | InvestmentMutation
  | ContactMutation
  | FundMutation
  | BudgetMutation
  | ViewMutation
  | TransactionTemplateMutation;
