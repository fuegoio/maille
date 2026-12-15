import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ACCOUNT, COUNTERPARTY, type Gql, Id, NewId, text } from "./shared";

export function registerContactsWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "create_contact",
    {
      title: "Add a contact",
      description: "Adds another Maille user as a contact, by their user ID.",
      inputSchema: z.object({ id: NewId, contact: Id.describe("User ID of the contact.") }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createContact } = await gql<{ createContact: unknown }>(
        `mutation CreateContact($id: String!, $contact: String!) {
          createContact(id: $id, contact: $contact) { id contact { id name email } }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createContact);
    },
  );

  server.registerTool(
    "delete_contact",
    {
      title: "Remove a contact",
      description: "Removes a contact.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteContact } = await gql<{ deleteContact: unknown }>(
        `mutation DeleteContact($id: String!) { deleteContact(id: $id) }`,
        { id },
      );
      return text(deleteContact);
    },
  );

  server.registerTool(
    "create_counterparty",
    {
      title: "Create a counterparty",
      description:
        "Creates a counterparty (a person or company money flows to/from), optionally linked to a contact and holding its own account.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        account: Id.describe("Liabilities account representing the counterparty."),
        contact: Id.optional().describe("Contact (user) this counterparty represents."),
        description: z.string().optional(),
        initialBalance: z.number().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createCounterparty } = await gql<{ createCounterparty: unknown }>(
        `mutation CreateCounterparty($id: String!, $name: String!, $account: String!, $contact: String,
          $description: String, $initialBalance: Float) {
          createCounterparty(id: $id, name: $name, account: $account, contact: $contact,
            description: $description, initialBalance: $initialBalance) { ${COUNTERPARTY} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createCounterparty);
    },
  );

  server.registerTool(
    "update_counterparty",
    {
      title: "Update a counterparty",
      description:
        "Updates a counterparty's name, description, account, contact or initial balance.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        account: Id.optional(),
        contact: Id.optional(),
        description: z.string().optional(),
        initialBalance: z.number().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateCounterparty } = await gql<{ updateCounterparty: unknown }>(
        `mutation UpdateCounterparty($id: String!, $name: String, $account: String, $contact: String,
          $description: String, $initialBalance: Float) {
          updateCounterparty(id: $id, name: $name, account: $account, contact: $contact,
            description: $description, initialBalance: $initialBalance) { ${COUNTERPARTY} }
        }`,
        args,
      );
      return text(updateCounterparty);
    },
  );

  server.registerTool(
    "delete_counterparty",
    {
      title: "Delete a counterparty",
      description: "Deletes a counterparty.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteCounterparty } = await gql<{ deleteCounterparty: unknown }>(
        `mutation DeleteCounterparty($id: String!) { deleteCounterparty(id: $id) }`,
        { id },
      );
      return text(deleteCounterparty);
    },
  );

  server.registerTool(
    "share_account",
    {
      title: "Share an account with a contact",
      description: "Shares one of your accounts with another user (a contact's user ID).",
      inputSchema: z.object({
        id: Id.describe("Account to share."),
        userId: Id.describe("User to share with."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { shareAccount } = await gql<{ shareAccount: unknown }>(
        `mutation ShareAccount($id: String!, $userId: String!) {
          shareAccount(id: $id, userId: $userId) { ${ACCOUNT} }
        }`,
        args,
      );
      return text(shareAccount);
    },
  );

  server.registerTool(
    "share_activity",
    {
      title: "Share an activity with a contact",
      description:
        "Shares an activity with another user (a contact's user ID) so they see it in their ledger.",
      inputSchema: z.object({
        id: Id.describe("Activity to share."),
        userId: Id.describe("User to share with."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { shareActivity } = await gql<{ shareActivity: unknown }>(
        `mutation ShareActivity($id: String!, $userId: String!) {
          shareActivity(id: $id, userId: $userId) { user liability accounts { account amount } }
        }`,
        args,
      );
      return text(shareActivity);
    },
  );
}
