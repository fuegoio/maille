import type { McpConfig } from "./config.js";

export class MailleApiError extends Error {}

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

export async function gql<T>(
  config: McpConfig,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}/graphql`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (error) {
    throw new MailleApiError(
      `Cannot reach the Maille API at ${config.apiUrl}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (response.status === 401) {
    throw new MailleApiError(
      "Unauthorized (401). The token is invalid or expired: run `maille login` again or set MAILLE_API_TOKEN.",
    );
  }
  if (!response.ok) {
    throw new MailleApiError(`HTTP ${response.status}: ${response.statusText}`);
  }

  const json = (await response.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    throw new MailleApiError(json.errors.map((error) => error.message).join("\n"));
  }
  if (!json.data) {
    throw new MailleApiError("No data returned from the API");
  }
  return json.data;
}
