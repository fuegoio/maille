import { afterAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { createTestDatabase, dropTestDatabase } from "./helpers";

/**
 * End-to-end tests for the API: the full server boots against a real
 * Postgres database. One booted server per test run: bun test shares a
 * single process across files, so keep every e2e suite in this file.
 */

//
// Environment must be set before importing app modules.
//

const databaseName = await createTestDatabase();

process.env.DATABASE_URL = `postgres://postgres:postgres@localhost:5432/${databaseName}`;
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.LOG_LEVEL = "silent";

const { migrate } = await import("drizzle-orm/postgres-js/migrator");
const { db } = await import("@/database");
const { startServer } = await import("@/server");

await migrate(db, {
  migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
});
const server = startServer(0);
const baseUrl = `http://localhost:${server.port}`;

afterAll(async () => {
  server.stop(true);
  await dropTestDatabase(databaseName);
});

//
// Test helpers
//

type TestUser = {
  userId: string;
  token: string;
  bankAccountId: string;
  expenseAccountId: string;
  revenueAccountId: string;
  investmentAccountId: string;
};

const signUp = async (): Promise<{ userId: string; token: string }> => {
  const response = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Test User",
      email: `e2e-${crypto.randomUUID()}@test.maille.dev`,
      password: "Password123!",
    }),
  });
  if (!response.ok) {
    throw new Error(`sign-up failed: ${response.status} ${await response.text()}`);
  }
  const body = (await response.json()) as { user?: { id?: string }; token?: string };
  const token = response.headers.get("set-auth-token") ?? body.token;
  if (!token || !body.user?.id) {
    throw new Error(`sign-up response missing token or user: ${JSON.stringify(body)}`);
  }
  return { userId: body.user.id, token };
};

const gql = async <T>(
  token: string,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> => {
  const response = await fetch(`${baseUrl}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length) {
    throw new Error(`GraphQL error: ${body.errors[0]?.message}`);
  }
  return body.data as T;
};

const CREATE_ACCOUNT = /* GraphQL */ `
  mutation CreateAccount($id: String!, $name: String!, $type: String!, $movements: Boolean, $startingBalance: Float) {
    createAccount(id: $id, name: $name, type: $type, movements: $movements, startingBalance: $startingBalance) {
      id
      type
    }
  }
`;

const createUser = async (): Promise<TestUser> => {
  const { userId, token } = await signUp();
  const mkAccount = (name: string, type: string, withMovements = false, startingBalance?: number) =>
    gql<{ createAccount: { id: string } }>(token, CREATE_ACCOUNT, {
      id: crypto.randomUUID(),
      name,
      type,
      movements: withMovements,
      startingBalance: startingBalance ?? null,
    }).then((data) => data.createAccount.id);

  const [bankAccountId, expenseAccountId, revenueAccountId, investmentAccountId] =
    await Promise.all([
      mkAccount("Checking", "bank_account", true),
      mkAccount("Expenses", "expense"),
      mkAccount("Income", "revenue"),
      mkAccount("Broker", "investment_account"),
    ]);

  return {
    userId,
    token,
    bankAccountId,
    expenseAccountId,
    revenueAccountId,
    investmentAccountId,
  };
};

const CREATE_INVESTMENT = /* GraphQL */ `
  mutation CreateInvestment(
    $id: String!
    $account: String!
    $name: String!
    $initialQuantity: Float
  ) {
    createInvestment(
      id: $id
      account: $account
      name: $name
      initialQuantity: $initialQuantity
    ) {
      id
    }
  }
`;

const UPDATE_INVESTMENT = /* GraphQL */ `
  mutation UpdateInvestment(
    $id: String!
    $name: String
    $symbol: String
    $description: String
    $initialQuantity: Float
    $initialPrice: Float
  ) {
    updateInvestment(
      id: $id
      name: $name
      symbol: $symbol
      description: $description
      initialQuantity: $initialQuantity
      initialPrice: $initialPrice
    ) {
      id
    }
  }
`;

describe("investments", () => {
  it("updateInvestment accepts and persists initialPrice", async () => {
    const user = await createUser();
    const investmentId = crypto.randomUUID();
    await gql<{ createInvestment: { id: string } }>(user.token, CREATE_INVESTMENT, {
      id: investmentId,
      account: user.investmentAccountId,
      name: "World ETF",
      initialQuantity: 10,
    });

    const updated = await gql<{ updateInvestment: { id: string } }>(user.token, UPDATE_INVESTMENT, {
      id: investmentId,
      initialPrice: 100,
    });
    expect(updated.updateInvestment.id).toBe(investmentId);

    const data = await gql<{ investments: { id: string; initialPrice: number | null }[] }>(
      user.token,
      `query { investments { id initialPrice } }`,
    );
    expect(data.investments.find((i) => i.id === investmentId)?.initialPrice).toBe(100);
  });

  it("updateInvestment clears initialPrice when passed null", async () => {
    const user = await createUser();
    const investmentId = crypto.randomUUID();
    await gql<{ createInvestment: { id: string } }>(user.token, CREATE_INVESTMENT, {
      id: investmentId,
      account: user.investmentAccountId,
      name: "World ETF",
      initialQuantity: 10,
    });

    await gql(user.token, UPDATE_INVESTMENT, { id: investmentId, initialPrice: 100 });
    await gql(user.token, UPDATE_INVESTMENT, { id: investmentId, initialPrice: null });

    const data = await gql<{ investments: { id: string; initialPrice: number | null }[] }>(
      user.token,
      `query { investments { id initialPrice } }`,
    );
    expect(data.investments.find((i) => i.id === investmentId)?.initialPrice).toBeNull();
  });
});
