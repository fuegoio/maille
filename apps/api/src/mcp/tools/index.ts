import type { McpServer } from "@modelcontextprotocol/server";
import { MCP_WRITE_SCOPE } from "@/auth";
import type { McpCaller } from "../graphql";
import { registerActivitiesReadTools, registerActivitiesWriteTools } from "./activities";
import { registerAssetsReadTools, registerAssetsWriteTools } from "./assets";
import { registerContactsWriteTools } from "./contacts";
import { registerLedgerReadTools, registerLedgerWriteTools } from "./ledger";
import { registerMovementsReadTools, registerMovementsWriteTools } from "./movements";
import { registerTemplatesReadTools, registerTemplatesWriteTools } from "./transactions/templates";
import { makeGql } from "./shared";

/**
 * Curated MCP tools over the Maille GraphQL API. Each tool runs one GraphQL
 * operation as the authenticated user, so ownership checks, history and sync
 * events are the same as for the web UI and the CLI. Read tools need
 * `maille:read`, write tools `maille:write`.
 */
export function registerTools(server: McpServer, caller: McpCaller) {
  const gql = makeGql(caller);

  registerLedgerReadTools(server, gql);
  registerMovementsReadTools(server, gql);
  registerActivitiesReadTools(server, gql);
  registerAssetsReadTools(server, gql);
  registerTemplatesReadTools(server, gql);

  if (!caller.scopes.includes(MCP_WRITE_SCOPE)) {
    return;
  }

  registerMovementsWriteTools(server, gql);
  registerActivitiesWriteTools(server, gql);
  registerLedgerWriteTools(server, gql);
  registerAssetsWriteTools(server, gql);
  registerContactsWriteTools(server, gql);
  registerTemplatesWriteTools(server, gql);
}
