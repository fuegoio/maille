import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import type { User } from "better-auth";
import { eq } from "drizzle-orm";
import { auth, mcpConfig, MCP_READ_SCOPE, MCP_WRITE_SCOPE } from "@/auth";
import { db } from "@/database";
import { user } from "@/tables";
import type { McpCaller } from "./graphql";
import { registerTools } from "./tools/index";

const INSTRUCTIONS =
  "Maille is a double-entry personal ledger. Movements are lines from bank statements; " +
  "activities are what actually happened, backed by transactions between accounts. Reconciling " +
  "means linking movements to activities until their amounts match. Call get_ledger_overview " +
  "first to resolve account, category and project IDs. Amounts are in the user's currency; " +
  "dates are YYYY-MM-DD.";

const mcpServerHandler = createMcpHandler(({ authInfo }) => {
  const server = new McpServer(
    { name: "maille", version: "1.0.0" },
    { instructions: INSTRUCTIONS, capabilities: { tools: {} } },
  );
  const caller = authInfo?.extra?.caller as McpCaller | undefined;
  if (caller) {
    registerTools(server, caller);
  }
  return server;
});

const handleAuthenticated = mcpConfig
  ? requireMcpAuth(
      auth,
      async (request, claims) => {
        const userRow = claims.sub
          ? (await db.select().from(user).where(eq(user.id, claims.sub)).limit(1))[0]
          : undefined;
        if (!userRow) {
          return Response.json({ error: "invalid_token" }, { status: 401 });
        }
        const scopes = typeof claims.scope === "string" ? claims.scope.split(" ") : [];
        const caller: McpCaller = {
          user: userRow as User,
          clientId: String(claims.azp),
          scopes,
        };
        return mcpServerHandler.fetch(request, {
          authInfo: {
            token: request.headers.get("authorization")?.replace(/^\w+\s+/, "") ?? "",
            clientId: caller.clientId,
            scopes,
            expiresAt: claims.exp,
            extra: { caller },
          },
        });
      },
      {
        resource: mcpConfig.resource,
        issuer: mcpConfig.issuer,
        requiredScopes: [MCP_READ_SCOPE],
        challengeScopes: [MCP_READ_SCOPE, MCP_WRITE_SCOPE, "offline_access"],
      },
    )
  : undefined;

/** Serves `/api/mcp`. Returns 404 when the MCP server is disabled (no BETTER_AUTH_URL). */
export const handleMcpRequest = async (request: Request): Promise<Response> => {
  if (!handleAuthenticated) {
    return new Response("MCP server disabled: set BETTER_AUTH_URL", { status: 404 });
  }
  return handleAuthenticated(request);
};
