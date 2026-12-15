import { execute, parse, type GraphQLFormattedError } from "graphql";
import type { Session, User } from "better-auth";
import { schema } from "@/api";

/** The user behind an MCP request, as resolved from its verified access token. */
export type McpCaller = {
  user: User;
  /** OAuth client the token was issued to (`azp`), e.g. a ChatGPT connector. */
  clientId: string;
  scopes: string[];
};

export class McpToolError extends Error {}

/**
 * Executes a GraphQL operation in-process as the MCP caller. Resolvers only
 * read `ctx.user` and use `ctx.session.id` as the client ID of sync events and
 * history entries, which identifies the OAuth client here.
 */
export async function runGraphQL<T>(
  caller: McpCaller,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const session = { id: `mcp-${caller.clientId}`, userId: caller.user.id } as Session;
  const result = await execute({
    schema,
    document: parse(query),
    variableValues: variables,
    contextValue: { user: caller.user, session },
  });
  if (result.errors?.length) {
    throw new McpToolError(
      result.errors.map((error: GraphQLFormattedError) => error.message).join("\n"),
    );
  }
  return result.data as T;
}
