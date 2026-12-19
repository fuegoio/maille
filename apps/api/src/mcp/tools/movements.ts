import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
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
} from "./shared";

export function registerMovementsReadTools(server: McpServer, gql: Gql) {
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
        offset: z
          .number()
          .int()
          .min(0)
          .default(0)
          .describe("Number of results to skip (for pagination)."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ status, account, search, from, to, limit, offset }) => {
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
      return text(page(filtered, limit, offset));
    },
  );

  server.registerTool(
    "get_movement",
    {
      title: "Get a bank movement by ID",
      description:
        "Returns a single bank movement with its reconciliation links. Use the ID or a unique " +
        "prefix of at least 8 characters.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const { movements } = await gql<{ movements: unknown[] }>(`{ movements { ${MOVEMENT} } }`);
      const found = movements.find((m) => {
        const mId = (m as { id: string }).id;
        return mId === id || (id.length >= 8 && mId.startsWith(id));
      });
      if (!found) {
        throw new Error(
          `Movement not found for ID "${id}". Use list_movements to see available IDs, ` +
            "or pass a unique prefix of at least 8 characters.",
        );
      }
      return text(found);
    },
  );
}

export function registerMovementsWriteTools(server: McpServer, gql: Gql) {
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
      const id = args.id ?? crypto.randomUUID();
      if (args.id) {
        const { movements } = await gql<{ movements: { id: string }[] }>(`{ movements { id } }`);
        const existing = movements.find((m) => m.id === args.id);
        if (existing) {
          const { movements: full } = await gql<{ movements: unknown[] }>(
            `{ movements { ${MOVEMENT} } }`,
          );
          const found = full.find((m) => (m as { id: string }).id === args.id) as Record<
            string,
            unknown
          >;
          return text({ ...found, idempotent: true });
        }
      }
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
          id,
          name: args.name,
          date: args.date,
          amount: args.amount,
          account: args.account,
        },
      );
      const activities = [...(createMovement.activities ?? [])];
      const warnings: string[] = [];
      if (args.activity) {
        if (Math.abs(args.activity.amount) > Math.abs(createMovement.amount) + 0.005) {
          warnings.push(
            `Over-linking: the activity link amount ${args.activity.amount} exceeds the movement ` +
              `amount ${createMovement.amount} in absolute terms.`,
          );
        }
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
      return text({
        ...createMovement,
        activities,
        status,
        ...(warnings.length ? { warnings } : {}),
      });
    },
  );

  server.registerTool(
    "update_movement",
    {
      title: "Update a bank movement",
      description: "Updates a movement's name, date, amount or account.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        date: IsoDate.optional(),
        amount: z.number().optional().describe("New amount with its sign."),
        account: Id.optional().describe("Move the movement to another account."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateMovement } = await gql<{ updateMovement: unknown }>(
        `mutation UpdateMovement($id: String!, $name: String, $date: Date, $amount: Float, $account: String) {
          updateMovement(id: $id, name: $name, date: $date, amount: $amount, account: $account) { ${MOVEMENT} }
        }`,
        args,
      );
      return text(updateMovement);
    },
  );

  server.registerTool(
    "delete_movement",
    {
      title: "Delete a bank movement",
      description:
        "Deletes a movement and cascades: all its reconciliation links (movement↔activity) are " +
        "removed. The linked activities themselves are kept and become incomplete again. " +
        "This is destructive — there is no undo.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteMovement } = await gql<{ deleteMovement: unknown }>(
        `mutation DeleteMovement($id: String!) { deleteMovement(id: $id) { id success } }`,
        { id },
      );
      return text(deleteMovement);
    },
  );
}
