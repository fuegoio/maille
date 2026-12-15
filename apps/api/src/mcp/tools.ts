import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MCP_WRITE_SCOPE } from "@/auth";
import { type McpCaller, runGraphQL } from "./graphql";

/**
 * Curated MCP tools over the Maille GraphQL API. Each tool runs one GraphQL
 * operation as the authenticated user, so ownership checks, history and sync
 * events are the same as for the web UI and the CLI.
 */

const Id = z.string().describe("Entity ID (UUID) or a unique prefix of at least 8 characters.");
const NewId = z
  .uuid()
  .optional()
  .describe("Optional UUID for the new entity. Generated when omitted.");
const IsoDate = z.iso.date().describe("Date as YYYY-MM-DD.");

const ACCOUNT = `id name type movements default startingBalance startingCashBalance`;
const MOVEMENT = `id date name amount account status activities { id activity amount }`;
const TRANSACTION = `id amount fromAccount toAccount fromAsset toAsset fromCounterparty toCounterparty fromInvestment toInvestment fromQuantity toQuantity`;
const ACTIVITY = `id name description date status amount category subcategory project types
  transactions { ${TRANSACTION} }
  movements { id movement amount }`;

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

const inRange = (date: string, from?: string, to?: string) =>
  (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);

const matches = (value: string | null | undefined, search?: string) =>
  !search || (value ?? "").toLowerCase().includes(search.toLowerCase());

const page = <T>(items: T[], limit: number) => ({
  total: items.length,
  returned: Math.min(items.length, limit),
  items: items.slice(0, limit),
});

const byDateDesc = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

export function registerTools(server: McpServer, caller: McpCaller) {
  const gql = <T>(query: string, variables?: Record<string, unknown>) =>
    runGraphQL<T>(caller, query, variables);

  server.registerTool(
    "get_ledger_overview",
    {
      title: "Ledger overview",
      description:
        "Returns the user's accounts, activity categories and subcategories, projects and funds. " +
        "Call this first to resolve the IDs needed by the other tools.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        await gql(`{
          accounts { ${ACCOUNT} }
          activityCategories { id name emoji }
          activitySubcategories { id name emoji category }
          projects { id name emoji startDate endDate }
          funds { id name parentFund startDate endDate }
        }`),
      ),
  );

  server.registerTool(
    "list_movements",
    {
      title: "List bank movements",
      description:
        "Lists bank movements (what the bank statement says), newest first. A movement is " +
        "'completed' when activities fully reconcile its amount, 'incomplete' otherwise.",
      inputSchema: z.object({
        status: z.enum(["incomplete", "completed"]).optional(),
        account: z.string().optional().describe("Only movements of this account ID."),
        search: z.string().optional().describe("Case-insensitive match on the movement name."),
        from: IsoDate.optional(),
        to: IsoDate.optional(),
        limit: z.number().int().min(1).max(500).default(50),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ status, account, search, from, to, limit }) => {
      const { movements } = await gql<{
        movements: { date: string; name: string; status: string; account: string }[];
      }>(`{ movements { ${MOVEMENT} } }`);
      const filtered = movements
        .filter(
          (m) =>
            (!status || m.status === status) &&
            (!account || m.account === account) &&
            matches(m.name, search) &&
            inRange(m.date, from, to),
        )
        .sort(byDateDesc);
      return text(page(filtered, limit));
    },
  );

  server.registerTool(
    "list_activities",
    {
      title: "List activities",
      description:
        "Lists activities (what actually happened, backed by double-entry transactions), newest " +
        "first. Status is 'scheduled' (future), 'incomplete' (not reconciled with movements) or " +
        "'completed'.",
      inputSchema: z.object({
        status: z.enum(["scheduled", "incomplete", "completed"]).optional(),
        category: z.string().optional().describe("Only activities of this category ID."),
        project: z.string().optional().describe("Only activities of this project ID."),
        search: z
          .string()
          .optional()
          .describe("Case-insensitive match on the activity name or description."),
        from: IsoDate.optional(),
        to: IsoDate.optional(),
        limit: z.number().int().min(1).max(500).default(50),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ status, category, project, search, from, to, limit }) => {
      const { activities } = await gql<{
        activities: {
          date: string;
          name: string;
          description: string | null;
          status: string;
          category: string | null;
          project: string | null;
        }[];
      }>(`{ activities { ${ACTIVITY} } }`);
      const filtered = activities
        .filter(
          (a) =>
            (!status || a.status === status) &&
            (!category || a.category === category) &&
            (!project || a.project === project) &&
            (matches(a.name, search) || matches(a.description, search)) &&
            inRange(a.date, from, to),
        )
        .sort(byDateDesc);
      return text(page(filtered, limit));
    },
  );

  server.registerTool(
    "list_assets_and_investments",
    {
      title: "List assets and investments",
      description: "Lists assets with their valuations, and investments with their price history.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        await gql(`{
          assets { id name description location account }
          assetValuations { id asset date value }
          investments { id name symbol description account initialQuantity initialPrice }
          investmentPrices { id investment date price }
        }`),
      ),
  );

  if (!caller.scopes.includes(MCP_WRITE_SCOPE)) {
    return;
  }

  server.registerTool(
    "create_movement",
    {
      title: "Create a bank movement",
      description:
        "Records a bank movement (a line from the bank statement) on an account, with its sign: " +
        "negative for money out, positive for money in. Optionally reconciles it with an " +
        "existing activity in the same call. When recording something the bank has already " +
        "reported, create the movement first (or together with the activity via `create_activity`) " +
        "— an activity with no linked movement stays incomplete.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        date: IsoDate,
        amount: z.number().describe("Movement amount with its sign: negative for money out."),
        account: Id.describe("Account the movement belongs to (a movements-enabled account)."),
        activity: z
          .object({
            id: Id.describe("Activity to reconcile with the new movement."),
            amount: z
              .number()
              .describe("Part of the movement attributed to this activity, with its sign."),
          })
          .optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createMovement } = await gql<{
        createMovement: {
          id: string;
          amount: number;
          activities: { id: string; activity: string; amount: number }[];
        };
      }>(
        `mutation CreateMovement($id: String!, $name: String!, $date: Date!, $amount: Float!, $account: String!) {
          createMovement(id: $id, name: $name, date: $date, amount: $amount, account: $account) { ${MOVEMENT} }
        }`,
        {
          id: args.id ?? crypto.randomUUID(),
          name: args.name,
          date: args.date,
          amount: args.amount,
          account: args.account,
        },
      );
      const activities = [...(createMovement.activities ?? [])];
      if (args.activity) {
        const { createMovementActivity } = await gql<{
          createMovementActivity: { id: string; activity: string; amount: number };
        }>(
          `mutation Reconcile($id: String!, $movementId: String!, $activityId: String!, $amount: Float!) {
            createMovementActivity(id: $id, movementId: $movementId, activityId: $activityId, amount: $amount) {
              id activity amount
            }
          }`,
          {
            id: crypto.randomUUID(),
            movementId: createMovement.id,
            activityId: args.activity.id,
            amount: args.activity.amount,
          },
        );
        activities.push(createMovementActivity);
      }
      const status =
        activities.reduce((sum, link) => sum + link.amount, 0) === createMovement.amount
          ? ("completed" as const)
          : ("incomplete" as const);
      return text({ ...createMovement, activities, status });
    },
  );

  server.registerTool(
    "create_activity",
    {
      title: "Create an activity",
      description:
        "Records an activity with one double-entry transaction moving `amount` (always positive) " +
        "from `fromAccount` to `toAccount`. For an expense paid from a bank account: from the " +
        "bank account to an expense account. For income: from a revenue account to the bank " +
        "account. Optionally reconciles a movement with it in the same call. If the bank " +
        "movement does not exist yet, create it with `create_movement` first — an activity " +
        "without a linked movement stays incomplete.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        description: z.string().optional(),
        date: IsoDate,
        amount: z.number().positive(),
        fromAccount: Id,
        toAccount: Id,
        category: Id.optional(),
        subcategory: Id.optional(),
        project: Id.optional(),
        movement: z
          .object({
            id: Id.describe("Movement to reconcile with the new activity."),
            amount: z
              .number()
              .describe("Part of the movement attributed to this activity, with its sign."),
          })
          .optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createActivity } = await gql<{ createActivity: unknown }>(
        `mutation CreateActivity($id: String!, $name: String!, $description: String, $date: Date!,
          $category: String, $subcategory: String, $project: String,
          $transactions: [TransactionInput!], $movement: ActivityMovementInput) {
          createActivity(id: $id, name: $name, description: $description, date: $date,
            category: $category, subcategory: $subcategory, project: $project,
            transactions: $transactions, movement: $movement) { ${ACTIVITY} }
        }`,
        {
          id: args.id ?? crypto.randomUUID(),
          name: args.name,
          description: args.description,
          date: args.date,
          category: args.category,
          subcategory: args.subcategory,
          project: args.project,
          transactions: [
            {
              id: crypto.randomUUID(),
              amount: args.amount,
              fromAccount: args.fromAccount,
              toAccount: args.toAccount,
            },
          ],
          movement: args.movement
            ? { id: crypto.randomUUID(), movement: args.movement.id, amount: args.movement.amount }
            : undefined,
        },
      );
      return text(createActivity);
    },
  );

  server.registerTool(
    "update_activity",
    {
      title: "Update an activity",
      description:
        "Updates an activity's name, description, date, category, subcategory or project. " +
        "Pass null to clear an optional field. Setting a category clears the subcategory.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        description: z.string().nullable().optional(),
        date: IsoDate.optional(),
        category: Id.nullable().optional(),
        subcategory: Id.nullable().optional(),
        project: Id.nullable().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateActivity } = await gql<{ updateActivity: unknown }>(
        `mutation UpdateActivity($id: String!, $name: String, $description: String, $date: Date,
          $category: String, $subcategory: String, $project: String) {
          updateActivity(id: $id, name: $name, description: $description, date: $date,
            category: $category, subcategory: $subcategory, project: $project) { ${ACTIVITY} }
        }`,
        args,
      );
      return text(updateActivity);
    },
  );

  server.registerTool(
    "reconcile_movement",
    {
      title: "Reconcile a movement with an activity",
      description:
        "Links a bank movement to an existing activity for `amount` (with the movement's sign). " +
        "A movement is completed once its links add up to its amount.",
      inputSchema: z.object({
        movement: Id,
        activity: Id,
        amount: z.number().describe("Part of the movement attributed to the activity."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ movement, activity, amount }) => {
      const { createMovementActivity } = await gql<{ createMovementActivity: unknown }>(
        `mutation Reconcile($id: String!, $movementId: String!, $activityId: String!, $amount: Float!) {
          createMovementActivity(id: $id, movementId: $movementId, activityId: $activityId, amount: $amount) {
            id activity amount
          }
        }`,
        { id: crypto.randomUUID(), movementId: movement, activityId: activity, amount },
      );
      return text(createMovementActivity);
    },
  );

  server.registerTool(
    "unreconcile_movement",
    {
      title: "Remove a movement reconciliation",
      description:
        "Removes one link between a movement and an activity (the `activities[].id` of a " +
        "movement). The movement and the activity themselves are kept.",
      inputSchema: z.object({ id: Id.describe("ID of the movement-activity link.") }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteMovementActivity } = await gql<{ deleteMovementActivity: unknown }>(
        `mutation Unreconcile($id: String!) { deleteMovementActivity(id: $id) { id success } }`,
        { id },
      );
      return text(deleteMovementActivity);
    },
  );
}
