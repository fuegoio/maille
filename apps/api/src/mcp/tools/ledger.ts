import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  ACCOUNT,
  ASSET_DEPRECIATION,
  CATEGORY,
  CONTACT,
  COUNTERPARTY,
  FUND,
  FUND_ALLOCATION,
  type Gql,
  Id,
  IsoDate,
  NewId,
  PROJECT,
  SUBCATEGORY,
  text,
  VIEW,
} from "./shared";

const camel = (snake: string) => snake.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function registerLedgerReadTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "get_ledger_overview",
    {
      title: "Ledger overview",
      description:
        "Returns the user's accounts, activity categories and subcategories, projects, funds " +
        "with their allocations, views, contacts, counterparties and asset depreciations. " +
        "Call this first to resolve the IDs needed by the other tools.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        await gql(`{
          accounts { ${ACCOUNT} }
          activityCategories { ${CATEGORY} }
          activitySubcategories { ${SUBCATEGORY} }
          projects { ${PROJECT} }
          funds { ${FUND} }
          fundAllocations { ${FUND_ALLOCATION} }
          views { ${VIEW} }
          contacts { ${CONTACT} }
          counterparties { ${COUNTERPARTY} }
          assetDepreciations { ${ASSET_DEPRECIATION} }
        }`),
      ),
  );

  server.registerTool(
    "list_views",
    {
      title: "List saved views",
      description: "Lists the user's saved views (named filters over activities or movements).",
      inputSchema: z.object({ limit: z.number().int().min(1).max(500).default(100) }),
      annotations: { readOnlyHint: true },
    },
    async ({ limit }) => {
      const { views } = await gql<{ views: unknown[] }>(`{ views { ${VIEW} } }`);
      return text(views.slice(0, limit));
    },
  );
}

type Fields = Record<string, z.ZodTypeAny>;

const pick = (args: Record<string, unknown>, fields: Fields) => {
  const vars: Record<string, unknown> = {};
  for (const key of Object.keys(fields)) {
    if (args[key] !== undefined) vars[key] = args[key];
  }
  return vars;
};

const registerSimpleCrud = (
  server: McpServer,
  gql: Gql,
  name: string,
  title: string,
  description: string,
  selection: string,
  deletes: string,
  createArgs: string,
  createFields: Fields,
  updateArgs: string,
  updateFields: Fields,
) => {
  const field = camel(name);
  // Extract variable names from createArgs and format as "name: $name" for mutation arguments
  const createVarAssignments = createArgs
    .split(",")
    .filter((s) => s.trim())
    .map((s) => {
      const trimmed = s.trim();
      const parts = trimmed.split(":");
      const varName = parts[0]?.trim()?.replace(/^\$/, "") ?? "";
      return varName ? `${varName}: $${varName}` : "";
    })
    .filter(Boolean)
    .join(", ");
  // Extract variable names from updateArgs
  const updateVarAssignments = updateArgs
    .split(",")
    .filter((s) => s.trim())
    .map((s) => {
      const trimmed = s.trim();
      const parts = trimmed.split(":");
      const varName = parts[0]?.trim()?.replace(/^\$/, "") ?? "";
      return varName ? `${varName}: $${varName}` : "";
    })
    .filter(Boolean)
    .join(", ");
  server.registerTool(
    `create_${name}`,
    {
      title,
      description,
      inputSchema: z.object({ id: NewId, ...createFields }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const created = (
        await gql<Record<string, unknown>>(
          `mutation Create($id: String!${createArgs}) {
          ${`create${field}`}(id: $id${createVarAssignments ? ", " + createVarAssignments : ""}) { ${selection} }
        }`,
          { id: args.id ?? crypto.randomUUID(), ...pick(args, createFields) },
        )
      )[`create${field}`];
      return text(created);
    },
  );
  server.registerTool(
    `update_${name}`,
    {
      title,
      description,
      inputSchema: z.object({ id: Id, ...updateFields }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const updated = (
        await gql<Record<string, unknown>>(
          `mutation Update($id: String!${updateArgs}) {
          ${`update${field}`}(id: $id${updateVarAssignments ? ", " + updateVarAssignments : ""}) { ${selection} }
        }`,
          { id: args.id, ...pick(args, updateFields) },
        )
      )[`update${field}`];
      return text(updated);
    },
  );
  server.registerTool(
    `delete_${name}`,
    {
      title,
      description,
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const deleted = (
        await gql<Record<string, unknown>>(
          `mutation Delete($id: String!) { ${`delete${field}`}(id: $id) ${deletes} }`,
          { id },
        )
      )[`delete${field}`];
      return text(deleted);
    },
  );
};

export function registerLedgerWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "create_account",
    {
      title: "Create an account",
      description:
        "Creates an account. Type is one of: bank_account, investment_account, assets, cash, liabilities, expense, revenue.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        type: z.string().min(1),
        movements: z
          .boolean()
          .optional()
          .describe("Whether the account has bank movements (true for bank accounts)."),
        startingBalance: z.number().optional(),
        startingCashBalance: z.number().optional(),
        defaultFund: Id.optional().describe(
          "Fund new transactions on this account classify into. Omit to leave the account " +
            "without a default fund: new money on it stays untracked.",
        ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createAccount } = await gql<{ createAccount: unknown }>(
        `mutation CreateAccount($id: String!, $name: String!, $type: String!, $movements: Boolean,
          $startingBalance: Float, $startingCashBalance: Float, $defaultFund: String) {
          createAccount(id: $id, name: $name, type: $type, movements: $movements,
            startingBalance: $startingBalance, startingCashBalance: $startingCashBalance,
            defaultFund: $defaultFund) { ${ACCOUNT} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createAccount);
    },
  );

  server.registerTool(
    "update_account",
    {
      title: "Update an account",
      description: "Updates an account's name, movements flag, starting balances or default fund.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        movements: z.boolean().optional(),
        startingBalance: z.number().optional(),
        startingCashBalance: z.number().optional(),
        defaultFund: Id.nullable()
          .optional()
          .describe(
            "Fund new transactions on this account classify into. Pass null to clear it, " +
              "leaving new money on the account untracked. Omit to leave it unchanged.",
          ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateAccount } = await gql<{ updateAccount: unknown }>(
        `mutation UpdateAccount($id: String!, $name: String, $movements: Boolean,
          $startingBalance: Float, $startingCashBalance: Float, $defaultFund: String) {
          updateAccount(id: $id, name: $name, movements: $movements,
            startingBalance: $startingBalance, startingCashBalance: $startingCashBalance,
            defaultFund: $defaultFund) { ${ACCOUNT} }
        }`,
        args,
      );
      return text(updateAccount);
    },
  );

  server.registerTool(
    "delete_account",
    {
      title: "Delete an account",
      description: "Deletes an account.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteAccount } = await gql<{ deleteAccount: unknown }>(
        `mutation DeleteAccount($id: String!) { deleteAccount(id: $id) { id success } }`,
        { id },
      );
      return text(deleteAccount);
    },
  );

  registerSimpleCrud(
    server,
    gql,
    "activity_category",
    "Create an activity category",
    "Creates an activity category.",
    CATEGORY,
    "{ id success }",
    ", $name: String!, $emoji: String, $color: String",
    { name: z.string().min(1), emoji: z.string().optional(), color: z.string().optional() },
    ", $name: String!, $emoji: String, $color: String",
    { name: z.string().min(1), emoji: z.string().optional(), color: z.string().optional() },
  );

  registerSimpleCrud(
    server,
    gql,
    "activity_subcategory",
    "Create an activity subcategory",
    "Creates an activity subcategory under a category.",
    SUBCATEGORY,
    "{ id success }",
    ", $name: String!, $category: String!, $emoji: String, $color: String",
    {
      name: z.string().min(1),
      category: Id,
      emoji: z.string().optional(),
      color: z.string().optional(),
    },
    ", $name: String!, $emoji: String, $color: String",
    { name: z.string().min(1), emoji: z.string().optional(), color: z.string().optional() },
  );

  registerSimpleCrud(
    server,
    gql,
    "project",
    "Create a project",
    "Creates a project (a tagged time window for activities).",
    PROJECT,
    "",
    ", $name: String!, $emoji: String, $startDate: Date, $endDate: Date",
    {
      name: z.string().min(1),
      emoji: z.string().optional(),
      startDate: IsoDate.optional(),
      endDate: IsoDate.optional(),
    },
    ", $name: String, $emoji: String, $startDate: Date, $endDate: Date",
    {
      name: z.string().min(1).optional(),
      emoji: z.string().optional(),
      startDate: IsoDate.optional(),
      endDate: IsoDate.optional(),
    },
  );

  registerSimpleCrud(
    server,
    gql,
    "fund",
    "Create a fund",
    "Creates a fund (a label for money, independent of the account it lives in).",
    FUND,
    "",
    ", $name: String!, $color: String, $parentFund: String, $startDate: Date, $endDate: Date",
    {
      name: z.string().min(1),
      color: z.string().optional(),
      parentFund: Id.optional(),
      startDate: IsoDate.optional(),
      endDate: IsoDate.optional(),
    },
    ", $name: String, $color: String, $parentFund: String, $startDate: Date, $endDate: Date",
    {
      name: z.string().min(1).optional(),
      color: z.string().optional(),
      parentFund: Id.optional(),
      startDate: IsoDate.optional(),
      endDate: IsoDate.optional(),
    },
  );

  registerSimpleCrud(
    server,
    gql,
    "view",
    "Create a saved view",
    "Creates a saved view (a named filter over activities or movements).",
    VIEW,
    "",
    ", $name: String!, $resource: String!, $scope: String!, $config: String!",
    {
      name: z.string().min(1),
      resource: z.string().min(1).describe("Resource the view filters: activities or movements."),
      scope: z.string().min(1),
      config: z.string().min(1).describe("Serialized filter configuration."),
    },
    ", $name: String, $config: String",
    { name: z.string().min(1).optional(), config: z.string().optional() },
  );

  server.registerTool(
    "set_fund_allocations",
    {
      title: "Set a fund's account allocations",
      description:
        "Replaces a fund's per-account allocation amounts in one call. Each allocation " +
        "claims `amount` of the account's untracked money for this fund; the total claimed " +
        "per account must not exceed what is available. To adjust a single account's " +
        "allocation, pass the full desired set (existing allocations for other accounts " +
        "are preserved only if included). Omit an account from the list to remove its allocation.",
      inputSchema: z.object({
        fund: Id,
        allocations: z.array(
          z.object({
            id: NewId,
            account: Id,
            amount: z.number().positive().describe("Amount to allocate (must be positive)."),
          }),
        ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { setFundAllocations } = await gql<{ setFundAllocations: unknown }>(
        `mutation SetFundAllocations($fund: String!, $allocations: [FundAllocationInput!]!) {
          setFundAllocations(fund: $fund, allocations: $allocations) { ${FUND_ALLOCATION} }
        }`,
        {
          fund: args.fund,
          allocations: args.allocations.map((a) => ({
            ...a,
            id: a.id ?? crypto.randomUUID(),
          })),
        },
      );
      return text(setFundAllocations);
    },
  );
}
