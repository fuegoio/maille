import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  ACTIVITY,
  byDateDesc,
  type Gql,
  Id,
  inRange,
  IsoDate,
  matches,
  NewId,
  page,
  text,
  TRANSACTION,
} from "./shared";

export function registerActivitiesReadTools(server: McpServer, gql: Gql) {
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
}

const FundMoveLeg = z.object({
  id: NewId,
  fromFund: Id.optional().describe("Fund the money leaves (expense, investment purchase)."),
  toFund: Id.optional().describe("Fund the money enters (revenue, refund, sale of investment)."),
  amount: z.number().positive().describe("Amount allocated to this leg, always positive."),
  note: z.string().optional(),
});

const withLegIds = (legs: z.infer<typeof FundMoveLeg>[] | undefined) =>
  legs?.map((leg) => ({ ...leg, id: leg.id ?? crypto.randomUUID() }));

const TransactionLegs = z.object({
  amount: z.number().positive().describe("Transaction amount, always positive."),
  fromAccount: Id,
  toAccount: Id,
  fromAsset: Id.optional(),
  toAsset: Id.optional(),
  fromCounterparty: Id.optional(),
  toCounterparty: Id.optional(),
  fromInvestment: Id.optional(),
  toInvestment: Id.optional(),
  fromQuantity: z.number().optional(),
  toQuantity: z.number().optional(),
  fundMoves: z
    .array(FundMoveLeg)
    .optional()
    .describe(
      "Fund legs pinning parts of the amount to funds. The unallocated remainder stays untracked; " +
        "the legs' amounts together must not exceed the transaction amount.",
    ),
});

export function registerActivitiesWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "create_activity",
    {
      title: "Create an activity",
      description:
        "Records an activity with one double-entry transaction moving `amount` (always positive) " +
        "from `fromAccount` to `toAccount`. For an expense paid from a bank account: from the " +
        "bank account to an expense account. For income: from a revenue account to the bank " +
        "account. `fundMoves` optionally pins parts of the amount to funds (e.g. fromFund for an " +
        "expense); the unallocated remainder stays untracked. Optionally reconciles a movement " +
        "with it in the same call. If the bank movement does not exist yet, create it with " +
        "`create_movement` first — an activity without a linked movement stays incomplete.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        description: z.string().optional(),
        date: IsoDate,
        amount: z.number().positive(),
        fromAccount: Id,
        toAccount: Id,
        fundMoves: z
          .array(FundMoveLeg)
          .optional()
          .describe(
            "Fund legs for the activity's transaction, e.g. [{ fromFund: '<fund-id>', amount }] " +
              "to draw the expense from a fund. Legs must not exceed the amount in total.",
          ),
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
              fundMoves: withLegIds(args.fundMoves),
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
    "delete_activity",
    {
      title: "Delete an activity",
      description: "Deletes an activity with its transactions and movement links.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteActivity } = await gql<{ deleteActivity: unknown }>(
        `mutation DeleteActivity($id: String!) { deleteActivity(id: $id) { id success } }`,
        { id },
      );
      return text(deleteActivity);
    },
  );

  server.registerTool(
    "add_transaction",
    {
      title: "Add a transaction to an activity",
      description:
        "Adds a double-entry transaction leg to an existing activity: `amount` (always " +
        "positive) moves from `fromAccount` to `toAccount`, optionally via an asset, " +
        "counterparty or investment.",
      inputSchema: TransactionLegs.extend({ id: NewId, activityId: Id }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { addTransaction } = await gql<{ addTransaction: unknown }>(
        `mutation AddTransaction($id: String!, $activityId: String!, $amount: Float!, $fromAccount: String!,
          $toAccount: String!, $fromAsset: String, $toAsset: String, $fromCounterparty: String,
          $toCounterparty: String, $fromInvestment: String, $toInvestment: String,
          $fromQuantity: Float, $toQuantity: Float, $fundMoves: [FundMoveInput!]) {
          addTransaction(id: $id, activityId: $activityId, amount: $amount, fromAccount: $fromAccount,
            toAccount: $toAccount, fromAsset: $fromAsset, toAsset: $toAsset,
            fromCounterparty: $fromCounterparty, toCounterparty: $toCounterparty,
            fromInvestment: $fromInvestment, toInvestment: $toInvestment,
            fromQuantity: $fromQuantity, toQuantity: $toQuantity, fundMoves: $fundMoves) { ${TRANSACTION} }
        }`,
        {
          ...args,
          id: args.id ?? crypto.randomUUID(),
          fundMoves: withLegIds(args.fundMoves),
        },
      );
      return text(addTransaction);
    },
  );

  server.registerTool(
    "update_transaction",
    {
      title: "Update a transaction leg",
      description:
        "Updates one transaction of an activity: amount, accounts or asset/counterparty/investment legs.",
      inputSchema: TransactionLegs.partial()
        .extend({ id: Id, activityId: Id })
        .refine((a) => Object.keys(a).length > 2, "At least one field to update"),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateTransaction } = await gql<{ updateTransaction: unknown }>(
        `mutation UpdateTransaction($id: String!, $activityId: String!, $amount: Float, $fromAccount: String,
          $toAccount: String, $fromAsset: String, $toAsset: String, $fromCounterparty: String,
          $toCounterparty: String, $fromInvestment: String, $toInvestment: String,
          $fromQuantity: Float, $toQuantity: Float, $fundMoves: [FundMoveInput!]) {
          updateTransaction(id: $id, activityId: $activityId, amount: $amount, fromAccount: $fromAccount,
            toAccount: $toAccount, fromAsset: $fromAsset, toAsset: $toAsset,
            fromCounterparty: $fromCounterparty, toCounterparty: $toCounterparty,
            fromInvestment: $fromInvestment, toInvestment: $toInvestment,
            fromQuantity: $fromQuantity, toQuantity: $toQuantity, fundMoves: $fundMoves) { ${TRANSACTION} }
        }`,
        { ...args, fundMoves: withLegIds(args.fundMoves) },
      );
      return text(updateTransaction);
    },
  );

  server.registerTool(
    "delete_transaction",
    {
      title: "Delete a transaction leg",
      description: "Removes one transaction from an activity. The activity itself is kept.",
      inputSchema: z.object({ id: Id, activityId: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id, activityId }) => {
      const { deleteTransaction } = await gql<{ deleteTransaction: unknown }>(
        `mutation DeleteTransaction($id: String!, $activityId: String!) {
          deleteTransaction(id: $id, activityId: $activityId) { id success }
        }`,
        { id, activityId },
      );
      return text(deleteTransaction);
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
    "update_movement_activity",
    {
      title: "Update a movement-activity link amount",
      description:
        "Changes how much of a movement is attributed to an activity (the link's `amount`).",
      inputSchema: z.object({
        id: Id.describe("ID of the movement-activity link (a movement's `activities[].id`)."),
        amount: z.number().describe("New attributed amount, with the movement's sign."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ id, amount }) => {
      const { updateMovementActivity } = await gql<{ updateMovementActivity: unknown }>(
        `mutation UpdateLink($id: String!, $amount: Float!) {
          updateMovementActivity(id: $id, amount: $amount) { id activity amount }
        }`,
        { id, amount },
      );
      return text(updateMovementActivity);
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
