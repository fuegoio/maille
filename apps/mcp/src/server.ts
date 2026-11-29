import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpConfig } from "./config.js";
import { gql } from "./client.js";
import { buildDocument, inputShape, operations } from "./operations.js";

export const SERVER_NAME = "maille-mcp";
export const SERVER_VERSION = "0.0.1";

export function createServer(config: McpConfig): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        "MCP server for a Maille personal-finance ledger. Every tool maps to one GraphQL read (list queries) " +
        "or action (mutation) of the Maille API. IDs are UUIDs; lookups accept unique prefixes of at least 8 characters. " +
        "Dates are ISO 8601 (YYYY-MM-DD). Amounts are signed floats in the user's currency.",
    },
  );

  for (const op of operations) {
    server.registerTool(
      op.name,
      {
        description: `[${op.kind === "query" ? "read" : "action"}] ${op.description}`,
        inputSchema: inputShape(op),
        annotations:
          op.kind === "query"
            ? { readOnlyHint: true, openWorldHint: true }
            : { destructiveHint: op.name.startsWith("delete"), openWorldHint: true },
      },
      async (args) => {
        try {
          const data = await gql<Record<string, unknown>>(
            config,
            buildDocument(op),
            args as Record<string, unknown>,
          );
          return {
            content: [
              { type: "text" as const, text: JSON.stringify(data[op.name] ?? data, null, 2) },
            ],
          };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: error instanceof Error ? error.message : String(error),
              },
            ],
          };
        }
      },
    );
  }

  server.registerResource(
    "operations",
    "maille://operations",
    {
      title: "Maille API operations",
      description:
        "Every read and action exposed by this server, with argument types and descriptions.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            operations.map((op) => ({
              name: op.name,
              kind: op.kind,
              description: op.description,
              args: op.args.map((a) => ({
                name: a.name,
                gqlType: a.gqlType,
                description: a.description,
              })),
            })),
            null,
            2,
          ),
        },
      ],
    }),
  );

  return server;
}
