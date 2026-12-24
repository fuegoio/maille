import { createYoga } from "graphql-yoga";
import { builder } from "./builder";
import { useAuth } from "./auth";
import { useGraphQLSSE } from "@graphql-yoga/plugin-graphql-sse";

import { registerActivitiesQueries } from "./activities/queries";
import { registerActivitiesMutations } from "./activities/mutations";
import { registerAccountsQueries } from "./accounts/queries";
import { registerAccountsMutations } from "./accounts/mutations";
import { registerMovementsQueries } from "./movements/queries";
import { registerMovementsMutations } from "./movements/mutations";
import { registerProjectsQueries } from "./projects/queries";
import { registerProjectsMutations } from "./projects/mutations";
import { registerFundsQueries } from "./funds/queries";
import { registerFundsMutations } from "./funds/mutations";
import { registerAssetsQueries } from "./assets/queries";
import { registerAssetsMutations } from "./assets/mutations";
import { registerDepreciationsQueries } from "./depreciations/queries";
import { registerDepreciationsMutations } from "./depreciations/mutations";
import { registerCounterpartiesQueries } from "./counterparties/queries";
import { registerCounterpartiesMutations } from "./counterparties/mutations";
import { registerInvestmentsQueries } from "./investments/queries";
import { registerInvestmentsMutations } from "./investments/mutations";
import { registerContactsQueries } from "./contacts/queries";
import { registerContactsMutations } from "./contacts/mutations";
import { registerViewsQueries } from "./views/queries";
import { registerViewsMutations } from "./views/mutations";
import { registerBudgetsQueries } from "./budgets/queries";
import { registerBudgetsMutations } from "./budgets/mutations";
import { registerTransactionTemplatesQueries } from "./transactions/templates/queries";
import { registerTransactionTemplatesMutations } from "./transactions/templates/mutations";

builder.queryType({});
registerActivitiesQueries();
registerAccountsQueries();
registerMovementsQueries();
registerProjectsQueries();
registerFundsQueries();
registerAssetsQueries();
registerDepreciationsQueries();
registerCounterpartiesQueries();
registerInvestmentsQueries();
registerContactsQueries();
registerViewsQueries();
registerBudgetsQueries();
registerTransactionTemplatesQueries();

builder.mutationType({});
registerActivitiesMutations();
registerMovementsMutations();
registerProjectsMutations();
registerFundsMutations();
registerAccountsMutations();
registerAssetsMutations();
registerDepreciationsMutations();
registerCounterpartiesMutations();
registerInvestmentsMutations();
registerContactsMutations();
registerViewsMutations();
registerBudgetsMutations();
registerTransactionTemplatesMutations();

export const schema = builder.toSchema();

export const yoga = createYoga({
  schema,
  plugins: [useAuth(), useGraphQLSSE()],
});
