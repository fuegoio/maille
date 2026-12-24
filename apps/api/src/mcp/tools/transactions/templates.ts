import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  type Gql,
  Id,
  matches,
  NewId,
  page,
  text,
  TRANSACTION,
  TRANSACTION_TEMPLATE,
} from "../shared";

export function registerTemplatesReadTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "list_transaction_templates",
    {
      title: "List transaction templates",
      description:
        "Lists reusable transaction templates, oldest first. A template's transaction and fund " +
        "move amounts are normalized proportions of a base amount (1 = 100%): they are scaled " +
        "by the base amount when the template is applied, either with apply_transaction_template " +
        "on an existing activity or with create_activity's templateId. Use `offset` to page " +
        "through results.",
      inputSchema: z.object({
        search: z.string().optional().describe("Case-insensitive match on the template name."),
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
    async ({ search, limit, offset }) => {
      const { transactionTemplates } = await gql<{ transactionTemplates: { name: string }[] }>(
        `{ transactionTemplates { ${TRANSACTION_TEMPLATE} } }`,
      );
      const filtered = transactionTemplates.filter((t) => matches(t.name, search));
      return text(page(filtered, limit, offset));
    },
  );

  server.registerTool(
    "get_transaction_template",
    {
      title: "Get a transaction template by ID",
      description:
        "Returns a single transaction template with its transactions (including fundMoves). " +
        "Amounts are normalized proportions of the base amount (1 = 100%). Use the ID or a " +
        "unique prefix of at least 8 characters.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const { transactionTemplates } = await gql<{ transactionTemplates: unknown[] }>(
        `{ transactionTemplates { ${TRANSACTION_TEMPLATE} } }`,
      );
      const prefix = id.length >= 8 ? id : null;
      const found = transactionTemplates.find((t) => {
        const tId = (t as { id: string }).id;
        return tId === id || (prefix && tId.startsWith(prefix));
      });
      if (!found) {
        throw new Error(
          `Transaction template not found for ID "${id}". Use list_transaction_templates to see ` +
            "available IDs, or pass a unique prefix of at least 8 characters.",
        );
      }
      return text(found);
    },
  );
}

const TemplateFundMoveInput = z
  .object({
    id: z
      .uuid()
      .describe("UUID for this fund leg. Required in templates (unlike activity fund moves)."),
    fromFund: Id.optional().describe("Fund the money leaves (expense, investment purchase)."),
    toFund: Id.optional().describe("Fund the money enters (revenue, refund, sale of investment)."),
    amount: z
      .number()
      .positive()
      .describe(
        "Normalized proportion of the base amount (e.g. 0.5 = 50%), always positive. Scaled by " +
          "the base amount when the template is applied.",
      ),
    note: z.string().optional(),
  })
  .refine((move) => move.fromFund || move.toFund, {
    message: "Each template fund move needs a fromFund or toFund.",
  });

const TemplateTransactionInput = z.object({
  amount: z
    .number()
    .positive()
    .describe(
      "Normalized proportion of the base amount (1 = 100%), always positive. All template " +
        "amounts are proportions: they are scaled by the base amount when the template is applied.",
    ),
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
    .array(TemplateFundMoveInput)
    .optional()
    .describe(
      "Fund legs pinning parts of the transaction to funds, as proportions of the base amount. " +
        "Each leg requires an `id` (UUID); the legs' amounts together must not exceed the " +
        "transaction's proportion.",
    ),
});

const TemplateTransactions = z
  .array(TemplateTransactionInput)
  .min(1)
  .describe(
    "Template transactions (no `id` — transactions are identified by their position). Amounts " +
      "are normalized proportions of the base amount (1 = 100%).",
  );

export function registerTemplatesWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "create_transaction_template",
    {
      title: "Create a transaction template",
      description:
        "Creates a reusable transaction template. Template transactions have no `id`; fund move " +
        "legs require one (UUID). All amounts (transactions and fund moves) are normalized " +
        "proportions of a base amount (1 = 100%), scaled by the base amount when the template " +
        "is applied via apply_transaction_template or create_activity's templateId. For example, " +
        "a template splitting every expense 80/20 between two funds uses fund move proportions " +
        "0.8 and 0.2.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        transactions: TemplateTransactions,
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createTransactionTemplate } = await gql<{ createTransactionTemplate: unknown }>(
        `mutation CreateTransactionTemplate($id: String!, $name: String!, $transactions: [TransactionTemplateTransactionInput!]!) {
          createTransactionTemplate(id: $id, name: $name, transactions: $transactions) { ${TRANSACTION_TEMPLATE} }
        }`,
        {
          id: args.id ?? crypto.randomUUID(),
          name: args.name,
          transactions: args.transactions,
        },
      );
      return text(createTransactionTemplate);
    },
  );

  server.registerTool(
    "update_transaction_template",
    {
      title: "Update a transaction template",
      description:
        "Updates a transaction template's name and/or transactions. Passing `transactions` " +
        "replaces the whole set (template transactions have no `id`; fund move legs require " +
        "one). Amounts are normalized proportions of the base amount (1 = 100%). Existing " +
        "activities are not affected.",
      inputSchema: z
        .object({
          id: Id,
          name: z.string().min(1).optional(),
          transactions: TemplateTransactions.optional(),
        })
        .refine((a) => a.name !== undefined || a.transactions !== undefined, {
          message: "Provide at least one field to update: name or transactions.",
        }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateTransactionTemplate } = await gql<{ updateTransactionTemplate: unknown }>(
        `mutation UpdateTransactionTemplate($id: String!, $name: String, $transactions: [TransactionTemplateTransactionInput!]) {
          updateTransactionTemplate(id: $id, name: $name, transactions: $transactions) { ${TRANSACTION_TEMPLATE} }
        }`,
        { id: args.id, name: args.name, transactions: args.transactions },
      );
      return text(updateTransactionTemplate);
    },
  );

  server.registerTool(
    "delete_transaction_template",
    {
      title: "Delete a transaction template",
      description:
        "Deletes a transaction template. Activities already created from it are kept. This is " +
        "destructive — there is no undo.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteTransactionTemplate } = await gql<{ deleteTransactionTemplate: boolean }>(
        `mutation DeleteTransactionTemplate($id: String!) { deleteTransactionTemplate(id: $id) }`,
        { id },
      );
      return text({ deleteTransactionTemplate });
    },
  );

  server.registerTool(
    "apply_transaction_template",
    {
      title: "Apply a transaction template to an activity",
      description:
        "Replaces an activity's transactions with the template's transactions, scaled by " +
        "`amount`: each template proportion is multiplied by the base amount (a proportion of 1 " +
        "becomes the full base amount). When `amount` is omitted, the base amount defaults to " +
        "the sum of the activity's current transaction amounts. Returns the new transactions " +
        "(with their fundMoves). To create a new activity from a template instead, use " +
        "create_activity with templateId.",
      inputSchema: z.object({
        activityId: Id.describe("Activity whose transactions are replaced by the template's."),
        templateId: Id,
        amount: z
          .number()
          .positive()
          .optional()
          .describe(
            "Base amount scaling the template's normalized proportions. Defaults to the sum of " +
              "the activity's current transaction amounts.",
          ),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ activityId, templateId, amount }) => {
      const { applyTransactionTemplate } = await gql<{ applyTransactionTemplate: unknown }>(
        `mutation ApplyTransactionTemplate($activityId: String!, $templateId: String!, $amount: Float) {
          applyTransactionTemplate(activityId: $activityId, templateId: $templateId, amount: $amount) { ${TRANSACTION} }
        }`,
        { activityId, templateId, amount },
      );
      return text(applyTransactionTemplate);
    },
  );
}
