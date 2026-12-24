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
  MOVEMENT,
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
        "'completed'. Each activity includes its `amounts` breakdown (expense, revenue, " +
        "investment, asset, neutral) and `transactions` with their `fundMoves`, so fund " +
        "assignments are visible directly. Use `offset` to page through results.",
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
        offset: z
          .number()
          .int()
          .min(0)
          .default(0)
          .describe("Number of results to skip (for pagination)."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ status, category, project, search, from, to, limit, offset }) => {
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
      return text(page(filtered, limit, offset));
    },
  );

  server.registerTool(
    "get_activity",
    {
      title: "Get an activity by ID",
      description:
        "Returns a single activity with its transactions (including fundMoves) and movement " +
        "links. Use the ID or a unique prefix of at least 8 characters.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const { activities } = await gql<{ activities: unknown[] }>(`{ activities { ${ACTIVITY} } }`);
      const prefix = id.length >= 8 ? id : null;
      const found = activities.find((a) => {
        const aId = (a as { id: string }).id;
        return aId === id || (prefix && aId.startsWith(prefix));
      });
      if (!found) {
        throw new Error(
          `Activity not found for ID "${id}". Use list_activities to see available IDs, ` +
            "or pass a unique prefix of at least 8 characters.",
        );
      }
      return text(found);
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
        "expense); the unallocated remainder stays untracked. Alternatively, pass `templateId` " +
        "to create the activity from a transaction template: `amount` is then the base amount " +
        "scaling the template's normalized proportions, and `fromAccount`/`toAccount`/`fundMoves` " +
        "must be omitted (they come from the template). Optionally reconciles a movement " +
        "with it in the same call. If the bank movement does not exist yet, create it with " +
        "`create_movement` first — an activity without a linked movement stays incomplete.",
      inputSchema: z
        .object({
          id: NewId,
          name: z.string().min(1),
          description: z.string().optional(),
          date: IsoDate,
          amount: z
            .number()
            .positive()
            .describe(
              "Transaction amount, always positive. When templateId is supplied, the base " +
                "amount scaling the template's normalized proportions.",
            ),
          templateId: Id.optional().describe(
            "Optional transaction template to instantiate instead of a manual transaction. " +
              "When supplied, the mutation receives templateId + amount and no transactions; " +
              "fromAccount, toAccount and fundMoves must be omitted (they come from the template).",
          ),
          fromAccount: Id.optional().describe("Required unless templateId is supplied."),
          toAccount: Id.optional().describe("Required unless templateId is supplied."),
          fundMoves: z
            .array(FundMoveLeg)
            .optional()
            .describe(
              "Fund legs for the activity's transaction, e.g. [{ fromFund: '<fund-id>', amount }] " +
                "to draw the expense from a fund. Legs must not exceed the amount in total. " +
                "Omit when templateId is supplied.",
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
        })
        .refine((a) => Boolean(a.templateId || (a.fromAccount && a.toAccount)), {
          message: "fromAccount and toAccount are required when templateId is not supplied.",
        })
        .refine((a) => !a.templateId || !a.fundMoves?.length, {
          message:
            "fundMoves cannot be combined with templateId: fund legs come from the template.",
        })
        .refine((a) => !a.templateId || (!a.fromAccount && !a.toAccount), {
          message:
            "fromAccount and toAccount cannot be combined with templateId: accounts come from the template.",
        }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const id = args.id ?? crypto.randomUUID();
      if (args.id) {
        const { activities } = await gql<{ activities: { id: string }[] }>(`{ activities { id } }`);
        const existing = activities.find((a) => a.id === args.id);
        if (existing) {
          const { activities: full } = await gql<{ activities: unknown[] }>(
            `{ activities { ${ACTIVITY} } }`,
          );
          const found = full.find((a) => (a as { id: string }).id === args.id) as Record<
            string,
            unknown
          >;
          return text({ ...found, idempotent: true });
        }
      }
      let transactions: Record<string, unknown>[] | undefined;
      let templateId: string | undefined;
      let amount: number | undefined;
      if (args.templateId) {
        templateId = args.templateId;
        amount = args.amount;
      } else {
        if (!args.fromAccount || !args.toAccount) {
          throw new Error(
            "fromAccount and toAccount are required when templateId is not supplied.",
          );
        }
        transactions = [
          {
            id: crypto.randomUUID(),
            amount: args.amount,
            fromAccount: args.fromAccount,
            toAccount: args.toAccount,
            fundMoves: withLegIds(args.fundMoves),
          },
        ];
      }
      const { createActivity } = await gql<{ createActivity: unknown }>(
        `mutation CreateActivity($id: String!, $name: String!, $description: String, $date: Date!,
          $category: String, $subcategory: String, $project: String,
          $transactions: [TransactionInput!], $templateId: String, $amount: Float, $movement: ActivityMovementInput) {
          createActivity(id: $id, name: $name, description: $description, date: $date,
            category: $category, subcategory: $subcategory, project: $project,
            transactions: $transactions, templateId: $templateId, amount: $amount, movement: $movement) { ${ACTIVITY} }
        }`,
        {
          id,
          name: args.name,
          description: args.description,
          date: args.date,
          category: args.category,
          subcategory: args.subcategory,
          project: args.project,
          transactions,
          templateId,
          amount,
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
        "Pass null to clear an optional field. Setting a category clears the subcategory. " +
        "The activity's `amount` is derived from its transactions — it is the sum of all " +
        "transaction amounts (gross), not a net figure. The `amounts` breakdown on the " +
        "returned activity shows expense / revenue / investment / asset / neutral splits. " +
        "To change the amount, update the underlying transactions with update_transaction.",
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
      description:
        "Deletes an activity and cascades: all its transactions (and their fund legs) are " +
        "removed, and all movement↔activity links pointing to it are unlinked (the movements " +
        "themselves are kept and become incomplete again). This is destructive — there is no undo.",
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
        "Updates one transaction of an activity: amount, accounts, asset/counterparty/" +
        "investment legs, or fund moves. `fundMoves` can be the sole update — pass " +
        "[{ fromFund: '<fund-id>', amount }] to assign a fund, or [] to clear all fund legs " +
        "on this transaction. Each leg replaces the previous set entirely.",
      inputSchema: TransactionLegs.partial()
        .extend({ id: Id, activityId: Id })
        .refine(
          (a) => Object.keys(a).filter((k) => k !== "id" && k !== "activityId").length > 0,
          "At least one field to update (besides id and activityId): amount, fromAccount, " +
            "toAccount, fundMoves, etc.",
        ),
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
        "A movement is completed once its links add up to its amount. Warns when the link would " +
        "over-link the movement (absolute linked amounts exceeding the movement amount) or when " +
        "the same activity is already linked to this movement.",
      inputSchema: z.object({
        movement: Id,
        activity: Id,
        amount: z.number().describe("Part of the movement attributed to the activity."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ movement, activity, amount }) => {
      const { movements } = await gql<{
        movements: {
          id: string;
          amount: number;
          activities: { id: string; activity: string; amount: number }[];
        }[];
      }>(`{ movements { ${MOVEMENT} } }`);
      const mov = movements.find((m) => m.id === movement || m.id.startsWith(movement));
      if (!mov) {
        throw new Error(
          `Movement not found for ID "${movement}". Use list_movements to see available IDs.`,
        );
      }
      const existingLinks = mov.activities ?? [];
      const absLinked = existingLinks.reduce((sum, l) => sum + Math.abs(l.amount), 0);
      const newAbsLinked = absLinked + Math.abs(amount);
      const warnings: string[] = [];
      if (newAbsLinked > Math.abs(mov.amount) + 0.005) {
        warnings.push(
          `Over-linking: absolute linked amounts would total ${newAbsLinked.toFixed(2)} ` +
            `but the movement amount is ${mov.amount.toFixed(2)}. The signed sum may still match, ` +
            `but this usually means duplicate or offsetting links.`,
        );
      }
      const duplicateLink = existingLinks.find(
        (l) => l.activity === activity || l.activity.startsWith(activity),
      );
      if (duplicateLink) {
        warnings.push(
          `Activity "${activity}" is already linked to this movement (link ${duplicateLink.id}, ` +
            `amount ${duplicateLink.amount}). Adding another link creates a duplicate. ` +
            `Use update_movement_activity to change the existing link instead.`,
        );
      }

      const { createMovementActivity } = await gql<{ createMovementActivity: unknown }>(
        `mutation Reconcile($id: String!, $movementId: String!, $activityId: String!, $amount: Float!) {
          createMovementActivity(id: $id, movementId: $movementId, activityId: $activityId, amount: $amount) {
            id activity amount
          }
        }`,
        { id: crypto.randomUUID(), movementId: mov.id, activityId: activity, amount },
      );
      const signedSum = existingLinks.reduce((s, l) => s + l.amount, 0) + amount;
      const status = signedSum === mov.amount ? "completed" : "incomplete";
      return text({
        ...(createMovementActivity as Record<string, unknown>),
        status,
        ...(warnings.length ? { warnings } : {}),
      });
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

  server.registerTool(
    "bulk_update_transactions",
    {
      title: "Bulk update transactions",
      description:
        "Applies the same update to every transaction matching a filter, in one call. " +
        "Filters: account (transactions touching this account), search (match on the parent " +
        "activity name/description), from/to date range. The update fields mirror " +
        "update_transaction — most commonly `fundMoves` to assign funds in bulk, e.g. " +
        "{ fundMoves: [{ fromFund: '<fund-id>', amount: <same as transaction amount> }] }. " +
        "Returns the count of updated transactions and their IDs.",
      inputSchema: z.object({
        account: Id.optional().describe("Only transactions involving this account."),
        search: z.string().optional().describe("Match on the parent activity name or description."),
        from: IsoDate.optional(),
        to: IsoDate.optional(),
        fundMoves: z
          .array(FundMoveLeg)
          .optional()
          .describe("Replacement fund legs for each matching transaction."),
        amount: z
          .number()
          .positive()
          .optional()
          .describe("New amount for each matching transaction."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ account, search, from, to, fundMoves, amount }) => {
      if (!fundMoves && amount === undefined) {
        throw new Error(
          "Provide at least one update field: fundMoves or amount. " +
            "Example: { account: '<account-id>', fundMoves: [{ fromFund: '<fund-id>', amount: 100 }] }",
        );
      }
      const { activities } = await gql<{
        activities: {
          id: string;
          name: string;
          description: string | null;
          date: string;
          transactions: { id: string; amount: number; fromAccount: string; toAccount: string }[];
        }[];
      }>(
        `{ activities { id name description date transactions { id amount fromAccount toAccount } } }`,
      );

      const matching: { activityId: string; transactionId: string; amount: number }[] = [];
      for (const activity of activities) {
        if (search && !matches(activity.name, search) && !matches(activity.description, search))
          continue;
        if (!inRange(activity.date, from, to)) continue;
        for (const tx of activity.transactions) {
          if (account && tx.fromAccount !== account && tx.toAccount !== account) continue;
          matching.push({ activityId: activity.id, transactionId: tx.id, amount: tx.amount });
        }
      }

      const updated: string[] = [];
      const failures: { transactionId: string; error: string }[] = [];
      for (const { activityId, transactionId, amount: txAmount } of matching) {
        try {
          await gql(
            `mutation UpdateTx($id: String!, $activityId: String!, $fundMoves: [FundMoveInput!], $amount: Float) {
              updateTransaction(id: $id, activityId: $activityId, fundMoves: $fundMoves, amount: $amount) { id }
            }`,
            {
              id: transactionId,
              activityId,
              fundMoves: fundMoves
                ? withLegIds(fundMoves.map((l) => ({ ...l, amount: l.amount ?? txAmount })))
                : undefined,
              amount,
            },
          );
          updated.push(transactionId);
        } catch (error) {
          failures.push({
            transactionId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return text({
        total: matching.length,
        updated: updated.length,
        transactionIds: updated,
        failures,
      });
    },
  );

  server.registerTool(
    "offset_activity",
    {
      title: "Offset an activity (reimbursement / transfer dedup)",
      description:
        "Atomically offsets an activity against a movement: unreconciles the activity's " +
        "existing movement links, re-links it for the offset amount, adds a balancing " +
        "transaction, and optionally deletes a duplicate activity. This replaces the 4-step " +
        "manual runbook (unreconcile → reconcile → add_transaction → delete_activity) " +
        "with one call, so intermediate broken states are avoided.",
      inputSchema: z.object({
        activity: Id.describe("Activity to offset."),
        movement: Id.describe("Movement to re-link the activity to."),
        offsetAmount: z
          .number()
          .describe(
            "New link amount (with the movement's sign). The activity is re-linked for this amount.",
          ),
        balancingTransaction: z
          .object({
            amount: z.number().positive(),
            fromAccount: Id,
            toAccount: Id,
            fundMoves: z.array(FundMoveLeg).optional(),
          })
          .optional()
          .describe(
            "Optional balancing transaction to add to the activity (e.g. the reimbursement leg).",
          ),
        deleteDuplicate: Id.optional().describe(
          "Optional duplicate activity ID to delete after the offset.",
        ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ activity, movement, offsetAmount, balancingTransaction, deleteDuplicate }) => {
      const steps: string[] = [];
      const { activities } = await gql<{
        activities: {
          id: string;
          movements: { id: string; movement: string; amount: number }[];
        }[];
      }>(`{ activities { id movements { id movement amount } } }`);
      const act = activities.find((a) => a.id === activity || a.id.startsWith(activity));
      if (!act) {
        throw new Error(`Activity not found for ID "${activity}".`);
      }

      for (const link of act.movements ?? []) {
        await gql(
          `mutation Unlink($id: String!) { deleteMovementActivity(id: $id) { id success } }`,
          { id: link.id },
        );
        steps.push(`unreconciled link ${link.id}`);
      }

      const { createMovementActivity } = await gql<{
        createMovementActivity: { id: string; activity: string; amount: number };
      }>(
        `mutation Relink($id: String!, $movementId: String!, $activityId: String!, $amount: Float!) {
          createMovementActivity(id: $id, movementId: $movementId, activityId: $activityId, amount: $amount) { id activity amount }
        }`,
        { id: crypto.randomUUID(), movementId: movement, activityId: act.id, amount: offsetAmount },
      );
      steps.push(`re-linked to movement ${movement} for ${offsetAmount}`);

      if (balancingTransaction) {
        await gql(
          `mutation AddBalancing($id: String!, $activityId: String!, $amount: Float!, $fromAccount: String!, $toAccount: String!, $fundMoves: [FundMoveInput!]) {
            addTransaction(id: $id, activityId: $activityId, amount: $amount, fromAccount: $fromAccount, toAccount: $toAccount, fundMoves: $fundMoves) { id }
          }`,
          {
            id: crypto.randomUUID(),
            activityId: act.id,
            amount: balancingTransaction.amount,
            fromAccount: balancingTransaction.fromAccount,
            toAccount: balancingTransaction.toAccount,
            fundMoves: withLegIds(balancingTransaction.fundMoves),
          },
        );
        steps.push(`added balancing transaction of ${balancingTransaction.amount}`);
      }

      if (deleteDuplicate) {
        await gql(`mutation DelDup($id: String!) { deleteActivity(id: $id) { id success } }`, {
          id: deleteDuplicate,
        });
        steps.push(`deleted duplicate activity ${deleteDuplicate}`);
      }

      return text({ activity: act.id, movement: createMovementActivity, steps });
    },
  );
}
