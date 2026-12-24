import type {
  Transaction,
  TransactionTemplate,
  TransactionTemplateTransaction,
} from "@maille/core/activities";
import type {
  HistoryAction,
  HistoryEntityType,
  HistoryChange,
  HistorySubject,
  SerializedHistoryEntry,
} from "@maille/core/history";
import type { ViewResource } from "@maille/core/views";

import { AccountType } from "@maille/core/accounts";
import { parseViewConfig } from "@maille/core/views";

import { graphql } from "./gql";
import { graphqlClient } from "./gql/client";
import { createTransactionTemplateMutation } from "./mutations/templates";
import { useAccounts } from "./stores/accounts";
import { useActivities } from "./stores/activities";
import { useAssets } from "./stores/assets";
import { useContacts } from "./stores/contacts";
import { useCounterparties } from "./stores/counterparties";
import { useCustomViews } from "./stores/customViews";
import { useAssetDepreciations } from "./stores/depreciations";
import { useFunds } from "./stores/funds";
import { useInvestments } from "./stores/investments";
import { useMovements } from "./stores/movements";
import { useProjects } from "./stores/projects";
import { storage } from "./stores/storage";
import { useSync } from "./stores/sync";
import { useTemplates } from "./stores/templates";

type SerializedHistoryEntryData = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  subject: string | null;
  changes: string;
  createdAt: number;
  user: string;
  clientId: string;
};

const deserializeHistoryEntry = (
  entry: SerializedHistoryEntryData,
): SerializedHistoryEntry => ({
  id: entry.id,
  entityType: entry.entityType as HistoryEntityType,
  entityId: entry.entityId,
  action: entry.action as HistoryAction,
  subject: entry.subject
    ? (JSON.parse(entry.subject) as HistorySubject)
    : undefined,
  changes: JSON.parse(entry.changes) as HistoryChange[],
  createdAt: new Date(entry.createdAt * 1000).toISOString(),
  user: entry.user,
  clientId: entry.clientId,
});

const userDataQuery = graphql(/* GraphQL */ `
  query UserData {
    activities {
      id
      name
      description
      date
      category
      subcategory
      project
      depreciation
      transactions {
        id
        amount
        fromAccount
        fromAsset
        fromCounterparty
        fromInvestment
        fromQuantity
        toAccount
        toAsset
        toCounterparty
        toInvestment
        toQuantity
        fundMoves {
          id
          fromFund
          toFund
          amount
          date
          note
          transaction
        }
      }
      movements {
        id
        movement
        amount
      }
      amount
      status
      sharing {
        user
        liability
        accounts {
          account
          amount
        }
      }
      history {
        id
        entityType
        entityId
        action
        subject
        changes
        createdAt
        user
        clientId
      }
    }

    activityCategories {
      id
      name
      emoji
    }

    activitySubcategories {
      id
      name
      category
      emoji
    }

    accounts {
      id
      name
      type
      default
      startingBalance
      startingCashBalance
      movements
      sharing {
        role
        sharedWith
        proportion
      }
    }

    movements {
      id
      date
      amount
      account
      name
      activities {
        id
        activity
        amount
      }
      status
      history {
        id
        entityType
        entityId
        action
        subject
        changes
        createdAt
        user
        clientId
      }
    }

    projects {
      id
      name
      emoji
      startDate
      endDate
    }

    funds {
      id
      name
      color
      startDate
      endDate
      parentFund
    }

    fundAllocations {
      id
      fund
      account
      amount
    }

    assets {
      id
      account
      name
      description
      location
    }

    assetValuations {
      id
      asset
      date
      value
    }

    assetDepreciations {
      id
      asset
      method
      basis
      months
      startMonth
      expenseAccount
      category
      subcategory
    }

    counterparties {
      id
      account
      name
      description
      contact
      initialBalance
    }

    investments {
      id
      account
      name
      symbol
      description
      initialQuantity
      initialPrice
    }

    investmentPrices {
      id
      investment
      date
      price
    }

    contacts {
      id
      contact {
        id
        name
        email
        image
      }
      createdAt
    }

    views {
      id
      name
      scope
      resource
      config
      createdAt
    }

    transactionTemplates {
      id
      name
      createdAt
      updatedAt
      transactions {
        amount
        fromAccount
        fromAsset
        fromCounterparty
        fromInvestment
        fromQuantity
        toAccount
        toAsset
        toCounterparty
        toInvestment
        toQuantity
        fundMoves {
          id
          fromFund
          toFund
          amount
          note
        }
      }
    }
  }
`);

type LegacyTransactionTemplate = {
  id: string;
  name: string;
  transactions: Omit<Transaction, "id">[];
};

const migrateLegacyTransactionTemplates = (
  serverTemplates: TransactionTemplate[],
) => {
  if (localStorage.getItem("transaction-templates-migrated")) return;

  const persisted = storage.getItem("transaction-templates") as {
    state?: { templates?: LegacyTransactionTemplate[] };
  } | null;
  const legacyTemplates = persisted?.state?.templates ?? [];
  const serverIds = new Set(serverTemplates.map((template) => template.id));

  for (const template of legacyTemplates) {
    if (!template.id || !template.name || serverIds.has(template.id)) continue;
    const transactions: TransactionTemplateTransaction[] =
      template.transactions.map((transaction) => {
        const legacyFundMoves = transaction.fundMoves ?? [];
        const fundMoveTotal = legacyFundMoves.reduce(
          (sum, move) => sum + Math.abs(move.amount),
          0,
        );
        return {
          amount: transaction.amount,
          fromAccount: transaction.fromAccount,
          fromAsset: transaction.fromAsset ?? null,
          fromCounterparty: transaction.fromCounterparty ?? null,
          fromInvestment: transaction.fromInvestment ?? null,
          fromQuantity: transaction.fromQuantity ?? null,
          toAccount: transaction.toAccount,
          toAsset: transaction.toAsset ?? null,
          toCounterparty: transaction.toCounterparty ?? null,
          toInvestment: transaction.toInvestment ?? null,
          toQuantity: transaction.toQuantity ?? null,
          fundMoves: legacyFundMoves.map((move) => ({
            id: move.id || crypto.randomUUID(),
            fromFund: move.fromFund,
            toFund: move.toFund,
            amount:
              fundMoveTotal > 0
                ? transaction.amount * (Math.abs(move.amount) / fundMoveTotal)
                : 0,
            note: move.note ?? null,
          })),
        };
      });
    const now = new Date().toISOString();
    useSync.getState().mutate({
      name: "createTransactionTemplate",
      mutation: createTransactionTemplateMutation,
      variables: { id: template.id, name: template.name, transactions },
      rollbackData: undefined,
      events: [
        {
          type: "createTransactionTemplate",
          payload: {
            id: template.id,
            name: template.name,
            transactions,
            createdAt: now,
            updatedAt: now,
          },
        },
      ],
    });
  }

  localStorage.setItem("transaction-templates-migrated", "true");
  storage.removeItem("transaction-templates");
};

export const fetchUserData = async () => {
  const userData = await graphqlClient.request(userDataQuery);
  useSync.setState({
    lastEventTimestamp: Date.now(),
  });

  // Populate every store with a single write that both clears and fills it:
  // per-item set() calls each trigger a full persist serialization to
  // localStorage, which freezes the tab on large datasets.

  // Populate accounts
  useAccounts.setState({
    accounts: userData.accounts.map((account) => ({
      ...account,
      type: account.type as AccountType,
      sharing: account.sharing.map((sharing) => ({
        ...sharing,
        role: sharing.role as "primary" | "secondary",
      })),
    })),
  });

  // Populate movements
  useMovements.setState({
    movements: userData.movements.map((movement) => ({
      ...movement,
      date: new Date(movement.date),
      history: movement.history.map(deserializeHistoryEntry),
      status:
        movement.activities.reduce((sum, ma) => sum + ma.amount, 0) ===
        movement.amount
          ? "completed"
          : "incomplete",
    })),
  });

  // Populate activities, with derived fields computed in one batched write
  useActivities.getState().setActivities(
    userData.activities.map((activity) => ({
      ...activity,
      date: new Date(activity.date),
      history: activity.history.map(deserializeHistoryEntry),
      transactions: activity.transactions.map((transaction) => ({
        ...transaction,
        fundMoves: (transaction.fundMoves ?? []).map((fundMove) => ({
          ...fundMove,
          date: new Date(fundMove.date),
        })),
      })),
    })),
  );

  // Populate activity categories and subcategories
  useActivities.setState({
    activityCategories: userData.activityCategories,
    activitySubcategories: userData.activitySubcategories,
  });

  // Populate asset depreciations, keeping one schedule per asset
  const depreciationsByAsset = new Map(
    userData.assetDepreciations.map((depreciation) => [
      depreciation.asset,
      {
        ...depreciation,
        method: "linear" as const,
        startMonth: new Date(depreciation.startMonth),
      },
    ]),
  );
  useAssetDepreciations.setState({
    depreciations: [...depreciationsByAsset.values()],
  });

  // Populate projects
  useProjects.setState({
    projects: userData.projects.map((project) => ({
      ...project,
      startDate: project.startDate ? new Date(project.startDate) : null,
      endDate: project.endDate ? new Date(project.endDate) : null,
    })),
  });

  // Populate funds (last one wins per id) and fund allocations
  const fundsById = new Map(
    userData.funds.map((fund) => [
      fund.id,
      {
        ...fund,
        startDate: fund.startDate ? new Date(fund.startDate) : null,
        endDate: fund.endDate ? new Date(fund.endDate) : null,
      },
    ]),
  );
  useFunds.setState({
    funds: [...fundsById.values()],
    fundAllocations: userData.fundAllocations,
  });

  // Populate assets and their estimated values
  useAssets.setState({
    assets: userData.assets.map((asset) => ({
      ...asset,
      value: 0, // TODO: determine value of asset
    })),
    assetValuations: userData.assetValuations.map((valuation) => ({
      ...valuation,
      date: new Date(valuation.date),
    })),
  });

  // Populate counterparties
  useCounterparties.setState({
    counterparties: userData.counterparties.map((counterparty) => ({
      ...counterparty,
      value: 0, // TODO: determine value of counterparty
    })),
  });

  // Populate investments and their price points
  useInvestments.setState({
    investments: userData.investments,
    investmentPrices: userData.investmentPrices.map((price) => ({
      ...price,
      date: new Date(price.date),
    })),
  });

  // Populate contacts
  useContacts.setState({
    contacts: userData.contacts.map((contact) => ({
      ...contact,
      createdAt: new Date(contact.createdAt),
    })),
  });

  // Populate views
  useCustomViews.getState().setViews(
    userData.views.map((view) => ({
      id: view.id,
      name: view.name,
      scope: view.scope,
      config: parseViewConfig(
        view.resource as ViewResource,
        JSON.parse(view.config) as unknown,
      ),
      createdAt: view.createdAt,
    })),
  );

  useTemplates.getState().setTemplates(userData.transactionTemplates);
  migrateLegacyTransactionTemplates(userData.transactionTemplates);

  return userData;
};

/**
 * Clear all stores data
 */
export const clearAllStores = () => {
  useAccounts.setState({ accounts: [] });
  useActivities.setState({
    activities: [],
    activityCategories: [],
    activitySubcategories: [],
  });
  useAssets.setState({ assets: [], assetValuations: [] });
  useAssetDepreciations.setState({ depreciations: [] });
  useContacts.setState({ contacts: [] });
  useCounterparties.setState({ counterparties: [] });
  useInvestments.setState({ investments: [], investmentPrices: [] });
  useMovements.setState({ movements: [] });
  useProjects.setState({ projects: [] });
  useFunds.setState({ funds: [], fundAllocations: [] });
  useCustomViews.setState({ views: [] });
  useTemplates.setState({ templates: [] });
};
