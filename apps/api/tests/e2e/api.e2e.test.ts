import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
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
// Public URLs of the MCP OAuth provider. Tokens are verified in-process, so
// they don't need to match the random port the test server listens on.
const MCP_ORIGIN = "http://localhost:3999";
const MCP_UI_ORIGIN = "http://localhost:5999";
process.env.BETTER_AUTH_URL = MCP_ORIGIN;
process.env.UI_URL = MCP_UI_ORIGIN;

const { migrate } = await import("drizzle-orm/postgres-js/migrator");
const { db } = await import("@/database");
const { startServer } = await import("@/server");
const {
  activities: activitiesTable,
  events: eventsTable,
  transactions: transactionsTable,
  transactionTemplates,
} = await import("@/tables");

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

const CREATE_MOVEMENT = /* GraphQL */ `
  mutation CreateMovement($id: String!, $name: String!, $date: Date!, $amount: Float!, $account: String!) {
    createMovement(id: $id, name: $name, date: $date, amount: $amount, account: $account) {
      id
      status
    }
  }
`;

const createMovement = async (
  user: TestUser,
  name: string,
  amount: number,
  date = "2026-09-01",
  account?: string,
): Promise<string> => {
  const data = await gql<{ createMovement: { id: string } }>(user.token, CREATE_MOVEMENT, {
    id: crypto.randomUUID(),
    name,
    date,
    amount,
    account: account ?? user.bankAccountId,
  });
  return data.createMovement.id;
};

const CREATE_FUND = /* GraphQL */ `
  mutation CreateFund($id: String!, $name: String!) {
    createFund(id: $id, name: $name) {
      id
    }
  }
`;

const createFund = async (user: TestUser, name: string): Promise<string> => {
  const data = await gql<{ createFund: { id: string } }>(user.token, CREATE_FUND, {
    id: crypto.randomUUID(),
    name,
  });
  return data.createFund.id;
};

const ACTIVITIES_FUND_MOVES_QUERY = /* GraphQL */ `
  query ActivitiesFundMoves {
    activities {
      id
      transactions {
        id
        amount
        fundMoves {
          id
          fromFund
          toFund
          amount
        }
      }
    }
  }
`;

const queryActivityFundMoves = async (user: TestUser, activityId: string) => {
  const data = await gql<{
    activities: {
      id: string;
      transactions: {
        id: string;
        amount: number;
        fundMoves: { id: string; fromFund: string | null; toFund: string | null; amount: number }[];
      }[];
    }[];
  }>(user.token, ACTIVITIES_FUND_MOVES_QUERY, {});
  return data.activities.find((activity) => activity.id === activityId)?.transactions ?? [];
};

const MOVEMENT_QUERY = /* GraphQL */ `
  query Movement {
    movements {
      id
      name
      amount
      status
      activities {
        id
        activity
        amount
      }
    }
  }
`;

const queryMovements = async (user: TestUser) =>
  gql<{
    movements: {
      id: string;
      name: string;
      amount: number;
      status: "incomplete" | "completed";
      activities: { id: string; activity: string; amount: number }[];
    }[];
  }>(user.token, MOVEMENT_QUERY, {});

const EVENTS_QUERY = /* GraphQL */ `
  query Events($lastSync: Float!) {
    events(lastSync: $lastSync) {
      type
      payload
      clientId
    }
  }
`;

const queryEvents = async (user: TestUser) =>
  gql<{ events: { type: string; payload: string; clientId: string }[] }>(user.token, EVENTS_QUERY, {
    lastSync: 0,
  });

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

const UPDATE_ACCOUNT = /* GraphQL */ `
  mutation UpdateAccount($id: String!, $defaultFund: String) {
    updateAccount(id: $id, defaultFund: $defaultFund) {
      id
      defaultFund
    }
  }
`;

describe("account default fund", () => {
  const queryDefaultFund = async (user: TestUser, accountId: string) => {
    const data = await gql<{ accounts: { id: string; defaultFund: string | null }[] }>(
      user.token,
      `query { accounts { id defaultFund } }`,
    );
    return data.accounts.find((a) => a.id === accountId)?.defaultFund;
  };

  it("updateAccount pins and clears the default fund", async () => {
    const user = await createUser();
    const fundId = await createFund(user, "House");

    const pinned = await gql<{ updateAccount: { defaultFund: string | null } }>(
      user.token,
      UPDATE_ACCOUNT,
      { id: user.bankAccountId, defaultFund: fundId },
    );
    expect(pinned.updateAccount.defaultFund).toBe(fundId);
    expect(await queryDefaultFund(user, user.bankAccountId)).toBe(fundId);

    const cleared = await gql<{ updateAccount: { defaultFund: string | null } }>(
      user.token,
      UPDATE_ACCOUNT,
      { id: user.bankAccountId, defaultFund: null },
    );
    expect(cleared.updateAccount.defaultFund).toBeNull();
    expect(await queryDefaultFund(user, user.bankAccountId)).toBeNull();
  });

  it("updateAccount rejects a fund that does not exist", async () => {
    const user = await createUser();
    await expect(
      gql(user.token, UPDATE_ACCOUNT, {
        id: user.bankAccountId,
        defaultFund: crypto.randomUUID(),
      }),
    ).rejects.toThrow("Fund not found");
  });

  it("updateAccount rejects another user's fund", async () => {
    const user = await createUser();
    const other = await createUser();
    const foreignFundId = await createFund(other, "Foreign");
    await expect(
      gql(user.token, UPDATE_ACCOUNT, {
        id: user.bankAccountId,
        defaultFund: foreignFundId,
      }),
    ).rejects.toThrow("Fund not found");
  });

  it("updateAccount rejects a default fund on an expense account", async () => {
    const user = await createUser();
    const fundId = await createFund(user, "House");
    await expect(
      gql(user.token, UPDATE_ACCOUNT, {
        id: user.expenseAccountId,
        defaultFund: fundId,
      }),
    ).rejects.toThrow("A default fund can only be set on balance accounts");
  });

  it("createAccount rejects a default fund on an expense account", async () => {
    const user = await createUser();
    const fundId = await createFund(user, "House");
    await expect(
      gql(
        user.token,
        `mutation CreateAccount($id: String!, $name: String!, $type: String!, $defaultFund: String) {
          createAccount(id: $id, name: $name, type: $type, defaultFund: $defaultFund) { id }
        }`,
        {
          id: crypto.randomUUID(),
          name: "More expenses",
          type: "expense",
          defaultFund: fundId,
        },
      ),
    ).rejects.toThrow("A default fund can only be set on balance accounts");
  });
});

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

describe("transaction templates", () => {
  const CREATE_TEMPLATE = /* GraphQL */ `
    mutation CreateTransactionTemplate(
      $id: String!
      $name: String!
      $transactions: [TransactionTemplateTransactionInput!]!
    ) {
      createTransactionTemplate(id: $id, name: $name, transactions: $transactions) {
        id
        name
        transactions {
          amount
          fromAccount
          toAccount
          fundMoves {
            id
            amount
          }
        }
      }
    }
  `;

  const TEMPLATE_QUERY = /* GraphQL */ `
    query TransactionTemplates {
      transactionTemplates {
        id
        name
        transactions {
          amount
          fromAccount
          toAccount
        }
      }
    }
  `;

  const createTemplate = async (
    user: TestUser,
    id: string,
    name: string,
    transactions: Record<string, unknown>[],
  ) =>
    gql<{ createTransactionTemplate: { id: string; name: string } }>(user.token, CREATE_TEMPLATE, {
      id,
      name,
      transactions,
    });

  it("persists user-scoped CRUD", async () => {
    const owner = await createUser();
    const intruder = await createUser();
    const templateId = crypto.randomUUID();
    const transactions = [
      {
        amount: 1,
        fromAccount: owner.bankAccountId,
        toAccount: owner.expenseAccountId,
        fundMoves: [],
      },
    ];

    await createTemplate(owner, templateId, "Expense", transactions);
    const ownerTemplates = await gql<{
      transactionTemplates: { id: string; name: string }[];
    }>(owner.token, TEMPLATE_QUERY);
    expect(ownerTemplates.transactionTemplates).toEqual([
      expect.objectContaining({ id: templateId, name: "Expense" }),
    ]);
    const intruderTemplates = await gql<{
      transactionTemplates: unknown[];
    }>(intruder.token, TEMPLATE_QUERY);
    expect(intruderTemplates.transactionTemplates).toEqual([]);

    await gql(
      owner.token,
      `
      mutation UpdateTransactionTemplate($id: String!, $name: String, $transactions: [TransactionTemplateTransactionInput!]) {
        updateTransactionTemplate(id: $id, name: $name, transactions: $transactions) { id name }
      }
    `,
      {
        id: templateId,
        name: "Renamed",
        transactions: [
          {
            amount: 1,
            fromAccount: owner.revenueAccountId,
            toAccount: owner.bankAccountId,
            fundMoves: [],
          },
        ],
      },
    );
    const updated = await gql<{
      transactionTemplates: {
        id: string;
        name: string;
        transactions: { fromAccount: string; toAccount: string }[];
      }[];
    }>(owner.token, TEMPLATE_QUERY);
    expect(updated.transactionTemplates[0]).toEqual(
      expect.objectContaining({
        id: templateId,
        name: "Renamed",
        transactions: [
          expect.objectContaining({
            fromAccount: owner.revenueAccountId,
            toAccount: owner.bankAccountId,
          }),
        ],
      }),
    );

    await expect(
      gql(
        owner.token,
        `mutation EmptyUpdateTransactionTemplate($id: String!) {
          updateTransactionTemplate(id: $id) { id }
        }`,
        { id: templateId },
      ),
    ).rejects.toThrow("Provide at least one field to update");

    const deleted = await gql<{ deleteTransactionTemplate: boolean }>(
      owner.token,
      `mutation DeleteTransactionTemplate($id: String!) {
        deleteTransactionTemplate(id: $id)
      }`,
      { id: templateId },
    );
    expect(deleted.deleteTransactionTemplate).toBe(true);
  });

  it("rejects template fund legs that would be dropped during application", async () => {
    const user = await createUser();
    const transaction = {
      amount: 1,
      fromAccount: user.bankAccountId,
      toAccount: user.expenseAccountId,
    };

    await expect(
      createTemplate(user, crypto.randomUUID(), "Zero leg", [
        {
          ...transaction,
          fundMoves: [{ id: crypto.randomUUID(), fromFund: crypto.randomUUID(), amount: 0 }],
        },
      ]),
    ).rejects.toThrow("Template fund move amounts must be greater than zero");

    await expect(
      createTemplate(user, crypto.randomUUID(), "Fund-less leg", [
        {
          ...transaction,
          fundMoves: [{ id: crypto.randomUUID(), amount: 0.5 }],
        },
      ]),
    ).rejects.toThrow("Each template fund move needs a fromFund or toFund");

    const templateId = crypto.randomUUID();
    await createTemplate(user, templateId, "Valid", [{ ...transaction, fundMoves: [] }]);
    await expect(
      gql(
        user.token,
        `mutation UpdateInvalidTemplate($id: String!, $transactions: [TransactionTemplateTransactionInput!]) {
          updateTransactionTemplate(id: $id, transactions: $transactions) { id }
        }`,
        {
          id: templateId,
          transactions: [
            {
              ...transaction,
              fundMoves: [{ id: crypto.randomUUID(), fromFund: crypto.randomUUID(), amount: -0.5 }],
            },
          ],
        },
      ),
    ).rejects.toThrow("Template fund move amounts must be greater than zero");
  });

  it("creates an activity from a template with fresh ids and scaled fund moves", async () => {
    const user = await createUser();
    const otherUser = await createUser();
    const fundId = await createFund(user, "Template fund");
    const templateId = crypto.randomUUID();
    await createTemplate(
      user,
      templateId,
      "Split",
      [0.6, 0.4].map((amount) => ({
        amount,
        fromAccount: user.bankAccountId,
        toAccount: user.expenseAccountId,
        fundMoves: [
          {
            id: crypto.randomUUID(),
            fromFund: fundId,
            amount,
          },
        ],
      })),
    );

    const created = await gql<{
      createActivity: {
        id: string;
        transactions: {
          id: string;
          amount: number;
          fundMoves: { id: string; amount: number; date: string }[];
        }[];
      };
    }>(
      user.token,
      `
      mutation CreateActivityFromTemplate($id: String!, $templateId: String!, $amount: Float) {
        createActivity(
          id: $id
          name: "From template"
          date: "2026-02-03"
          templateId: $templateId
          amount: $amount
        ) {
          id
          transactions {
            id
            amount
            fundMoves { id amount date }
          }
        }
      }
    `,
      { id: crypto.randomUUID(), templateId, amount: 100 },
    );

    expect(created.createActivity.transactions.map((transaction) => transaction.amount)).toEqual([
      60, 40,
    ]);
    expect(
      new Set(created.createActivity.transactions.map((transaction) => transaction.id)).size,
    ).toBe(2);
    expect(
      created.createActivity.transactions.map((transaction) => transaction.fundMoves[0]?.amount),
    ).toEqual([60, 40]);
    expect(created.createActivity.transactions[0]?.fundMoves[0]?.date).toContain("2026-02-03");

    await expect(
      gql(
        user.token,
        `
      mutation ConflictingTemplateActivity($id: String!, $templateId: String!, $transactions: [TransactionInput!]) {
        createActivity(
          id: $id
          name: "Conflict"
          date: "2026-02-03"
          templateId: $templateId
          amount: 100
          transactions: $transactions
        ) { id }
      }
    `,
        {
          id: crypto.randomUUID(),
          templateId,
          transactions: [
            {
              id: crypto.randomUUID(),
              amount: 100,
              fromAccount: user.bankAccountId,
              toAccount: user.expenseAccountId,
            },
          ],
        },
      ),
    ).rejects.toThrow("either templateId or transactions");

    await expect(
      gql(
        otherUser.token,
        `
      mutation MissingTemplateActivity($id: String!, $templateId: String!) {
        createActivity(
          id: $id
          name: "Missing"
          date: "2026-02-03"
          templateId: $templateId
          amount: 100
        ) { id }
      }
    `,
        { id: crypto.randomUUID(), templateId },
      ),
    ).rejects.toThrow("Transaction template not found");
  });

  it("rolls back the whole activity when a template reference is missing", async () => {
    const user = await createUser();
    const templateId = crypto.randomUUID();
    const activityId = crypto.randomUUID();
    await createTemplate(user, templateId, "Partially invalid", [
      {
        amount: 0.5,
        fromAccount: user.bankAccountId,
        toAccount: user.expenseAccountId,
        fundMoves: [],
      },
      {
        amount: 0.5,
        fromAccount: crypto.randomUUID(),
        toAccount: user.expenseAccountId,
        fundMoves: [],
      },
    ]);

    await expect(
      gql(
        user.token,
        `mutation CreateInvalidTemplateActivity($id: String!, $templateId: String!) {
          createActivity(
            id: $id
            name: "Must roll back"
            date: "2026-02-03"
            templateId: $templateId
            amount: 100
          ) { id }
        }`,
        { id: activityId, templateId },
      ),
    ).rejects.toThrow("From account not found");

    expect(
      await db.select().from(activitiesTable).where(eq(activitiesTable.id, activityId)),
    ).toEqual([]);
    expect(
      await db.select().from(transactionsTable).where(eq(transactionsTable.activity, activityId)),
    ).toEqual([]);
    const storedEvents = await db
      .select()
      .from(eventsTable)
      .where(eq(eventsTable.user, user.userId));
    expect(storedEvents.some((event) => event.payload.includes(activityId))).toBe(false);
  });

  it("applies a template to an existing activity by replacing its transactions", async () => {
    const user = await createUser();
    const activityId = crypto.randomUUID();
    const previousTransactionId = crypto.randomUUID();
    await gql(
      user.token,
      `
      mutation CreateActivity($id: String!, $transactionId: String!) {
        createActivity(
          id: $id
          name: "Existing"
          date: "2026-02-03"
          transactions: [{
            id: $transactionId
            amount: 100
            fromAccount: "${user.bankAccountId}"
            toAccount: "${user.expenseAccountId}"
          }]
        ) { id }
      }
    `,
      { id: activityId, transactionId: previousTransactionId },
    );

    const templateId = crypto.randomUUID();
    await createTemplate(
      user,
      templateId,
      "Quarter split",
      [0.25, 0.75].map((amount) => ({
        amount,
        fromAccount: user.bankAccountId,
        toAccount: user.expenseAccountId,
        fundMoves: [],
      })),
    );
    const applied = await gql<{
      applyTransactionTemplate: { id: string; amount: number }[];
    }>(
      user.token,
      `
      mutation ApplyTransactionTemplate($activityId: String!, $templateId: String!, $amount: Float) {
        applyTransactionTemplate(
          activityId: $activityId
          templateId: $templateId
          amount: $amount
        ) { id amount }
      }
    `,
      { activityId, templateId, amount: 200 },
    );

    expect(applied.applyTransactionTemplate.map((transaction) => transaction.amount)).toEqual([
      50, 150,
    ]);
    expect(applied.applyTransactionTemplate.map((transaction) => transaction.id)).not.toContain(
      previousTransactionId,
    );
    const activities = await gql<{
      activities: { id: string; transactions: { id: string; amount: number }[] }[];
    }>(user.token, `query { activities { id transactions { id amount } } }`);
    const activity = activities.activities.find((item) => item.id === activityId);
    expect(activity?.transactions.map((transaction) => transaction.id).sort()).toEqual(
      applied.applyTransactionTemplate.map((transaction) => transaction.id).sort(),
    );

    const invalidTemplateId = crypto.randomUUID();
    await createTemplate(user, invalidTemplateId, "Invalid second leg", [
      {
        amount: 0.5,
        fromAccount: user.bankAccountId,
        toAccount: user.expenseAccountId,
        fundMoves: [],
      },
      {
        amount: 0.5,
        fromAccount: crypto.randomUUID(),
        toAccount: user.expenseAccountId,
        fundMoves: [],
      },
    ]);
    await expect(
      gql(
        user.token,
        `
        mutation ApplyInvalidTemplate($activityId: String!, $templateId: String!) {
          applyTransactionTemplate(
            activityId: $activityId
            templateId: $templateId
            amount: 100
          ) { id }
        }
      `,
        { activityId, templateId: invalidTemplateId },
      ),
    ).rejects.toThrow();
    const afterRollback = await gql<{
      activities: { id: string; transactions: { id: string }[] }[];
    }>(user.token, `query { activities { id transactions { id } } }`);
    expect(
      afterRollback.activities
        .find((item) => item.id === activityId)
        ?.transactions.map((transaction) => transaction.id)
        .sort(),
    ).toEqual(applied.applyTransactionTemplate.map((transaction) => transaction.id).sort());

    const invalidStoredTemplateId = crypto.randomUUID();
    await db.insert(transactionTemplates).values({
      id: invalidStoredTemplateId,
      user: user.userId,
      name: "Invalid stored leg",
      transactions: [
        {
          amount: 1,
          fromAccount: user.bankAccountId,
          toAccount: user.expenseAccountId,
          fundMoves: [
            {
              id: crypto.randomUUID(),
              fromFund: null,
              toFund: null,
              amount: 0,
              note: null,
            },
          ],
        },
      ],
    });
    await expect(
      gql(
        user.token,
        `mutation ApplyInvalidStoredTemplate($activityId: String!, $templateId: String!) {
          applyTransactionTemplate(activityId: $activityId, templateId: $templateId, amount: 100) { id }
        }`,
        { activityId, templateId: invalidStoredTemplateId },
      ),
    ).rejects.toThrow("Template fund move amounts must be greater than zero");
    const afterInvalidStoredTemplate = await gql<{
      activities: { id: string; transactions: { id: string }[] }[];
    }>(user.token, `query { activities { id transactions { id } } }`);
    expect(
      afterInvalidStoredTemplate.activities
        .find((item) => item.id === activityId)
        ?.transactions.map((transaction) => transaction.id)
        .sort(),
    ).toEqual(applied.applyTransactionTemplate.map((transaction) => transaction.id).sort());
  });
});

//
// MCP server (OAuth 2.1)
//

const MCP_RESOURCE = `${MCP_ORIGIN}/api/mcp`;
const MCP_REDIRECT_URI = "http://127.0.0.1:47823/callback";

type McpClient = { clientId: string };

const registerMcpClient = async (): Promise<McpClient> => {
  const response = await fetch(`${baseUrl}/api/auth/oauth2/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "E2E MCP client",
      redirect_uris: [MCP_REDIRECT_URI],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { client_id: string };
  return { clientId: body.client_id };
};

const pkce = async () => {
  const verifier = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: Buffer.from(digest).toString("base64url") };
};

/**
 * Runs the authorization code flow the way an MCP client does, with the
 * user's browser session standing in for the login page.
 */
const authorizeMcpClient = async (
  user: TestUser,
  client: McpClient,
  scope: string,
): Promise<{ accessToken: string; refreshToken: string; scope: string }> => {
  const { verifier, challenge } = await pkce();
  const authorizeUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
  for (const [key, value] of Object.entries({
    response_type: "code",
    client_id: client.clientId,
    redirect_uri: MCP_REDIRECT_URI,
    scope,
    state: "e2e-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: MCP_RESOURCE,
  })) {
    authorizeUrl.searchParams.set(key, value);
  }

  const authorize = await fetch(authorizeUrl, {
    redirect: "manual",
    headers: { authorization: `Bearer ${user.token}` },
  });
  const consentPage = new URL(authorize.headers.get("location") ?? "");
  expect(`${consentPage.origin}${consentPage.pathname}`).toBe(`${MCP_UI_ORIGIN}/consent`);

  const consent = await fetch(`${baseUrl}/api/auth/oauth2/consent`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      authorization: `Bearer ${user.token}`,
    },
    body: JSON.stringify({ accept: true, oauth_query: consentPage.search.slice(1) }),
  });
  expect(consent.status).toBe(200);
  const { url } = (await consent.json()) as { url: string };
  const callback = new URL(url);
  expect(callback.searchParams.get("state")).toBe("e2e-state");

  const token = await fetch(`${baseUrl}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: callback.searchParams.get("code") ?? "",
      redirect_uri: MCP_REDIRECT_URI,
      client_id: client.clientId,
      code_verifier: verifier,
      resource: MCP_RESOURCE,
    }),
  });
  expect(token.status).toBe(200);
  const tokens = (await token.json()) as {
    access_token: string;
    refresh_token: string;
    scope: string;
  };
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    scope: tokens.scope,
  };
};

/** Sends one JSON-RPC request to the MCP endpoint and decodes the (SSE or JSON) reply. */
const mcpRequest = async (
  accessToken: string,
  method: string,
  params?: Record<string, unknown>,
): Promise<{ status: number; wwwAuthenticate: string | null; body: any }> => {
  const response = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${accessToken}`,
      ...(method === "initialize" ? {} : { "mcp-protocol-version": "2025-06-18" }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await response.text();
  const json = response.headers.get("content-type")?.includes("text/event-stream")
    ? text
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => JSON.parse(line.slice("data: ".length)))
        .at(-1)
    : text
      ? JSON.parse(text)
      : null;
  return {
    status: response.status,
    wwwAuthenticate: response.headers.get("www-authenticate"),
    body: json,
  };
};

const callMcpTool = async (accessToken: string, name: string, args: Record<string, unknown>) => {
  const { body } = await mcpRequest(accessToken, "tools/call", { name, arguments: args });
  const result = body.result as { isError?: boolean; content: { text: string }[] };
  return {
    isError: result.isError ?? false,
    text: result.content[0]?.text ?? "",
    json: () => JSON.parse(result.content[0]?.text ?? "null"),
  };
};

describe("MCP server", () => {
  it("advertises OAuth discovery for MCP clients", async () => {
    const resource = await fetch(`${baseUrl}/.well-known/oauth-protected-resource/api/mcp`);
    expect(resource.status).toBe(200);
    expect(resource.headers.get("access-control-allow-origin")).toBe("*");
    const resourceMetadata = (await resource.json()) as {
      resource: string;
      authorization_servers: string[];
      scopes_supported: string[];
    };
    expect(resourceMetadata.resource).toBe(MCP_RESOURCE);
    expect(resourceMetadata.authorization_servers).toEqual([MCP_ORIGIN]);
    expect(resourceMetadata.scopes_supported).toEqual(["maille:read", "maille:write"]);

    const server = await fetch(`${baseUrl}/.well-known/oauth-authorization-server`);
    const serverMetadata = (await server.json()) as Record<string, unknown>;
    expect(serverMetadata.issuer).toBe(MCP_ORIGIN);
    expect(serverMetadata.registration_endpoint).toBe(`${MCP_ORIGIN}/api/auth/oauth2/register`);
    expect(serverMetadata.code_challenge_methods_supported).toEqual(["S256"]);
  });

  it("challenges unauthenticated requests and rejects session tokens", async () => {
    const anonymous = await mcpRequest("", "tools/list");
    expect(anonymous.status).toBe(401);
    expect(anonymous.wwwAuthenticate).toContain(
      `resource_metadata="${MCP_ORIGIN}/.well-known/oauth-protected-resource/api/mcp"`,
    );

    const user = await createUser();
    const withSessionToken = await mcpRequest(user.token, "tools/list");
    expect(withSessionToken.status).toBe(401);
  });

  it("sends the user to the UI login page when not signed in", async () => {
    const client = await registerMcpClient();
    const { challenge } = await pkce();
    const authorizeUrl = new URL(`${baseUrl}/api/auth/oauth2/authorize`);
    authorizeUrl.search = new URLSearchParams({
      response_type: "code",
      client_id: client.clientId,
      redirect_uri: MCP_REDIRECT_URI,
      scope: "maille:read",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: MCP_RESOURCE,
    }).toString();
    const response = await fetch(authorizeUrl, { redirect: "manual" });
    const location = new URL(response.headers.get("location") ?? "");
    expect(`${location.origin}${location.pathname}`).toBe(`${MCP_UI_ORIGIN}/login`);
    expect(location.searchParams.get("sig")).toBeTruthy();
  });

  it("reads and writes the ledger with a consented token", async () => {
    const user = await createUser();
    const client = await registerMcpClient();
    const { accessToken, refreshToken, scope } = await authorizeMcpClient(
      user,
      client,
      "maille:read maille:write offline_access",
    );
    expect(scope).toBe("maille:read maille:write offline_access");

    const initialize = await mcpRequest(accessToken, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "e2e", version: "1.0.0" },
    });
    expect(initialize.status).toBe(200);
    expect(initialize.body.result.serverInfo.name).toBe("maille");

    const tools = await mcpRequest(accessToken, "tools/list");
    const toolNames = (tools.body.result.tools as { name: string }[]).map((tool) => tool.name);
    expect(toolNames).toEqual(
      expect.arrayContaining([
        "get_ledger_overview",
        "list_movements",
        "create_movement",
        "create_activity",
        "list_transaction_templates",
        "create_transaction_template",
        "apply_transaction_template",
      ]),
    );

    const overview = (await callMcpTool(accessToken, "get_ledger_overview", {})).json();
    expect(overview.accounts.map((account: { id: string }) => account.id)).toContain(
      user.bankAccountId,
    );

    const movementId = await createMovement(user, "CB BAKERY", -42.5);

    const unreconciled = (
      await callMcpTool(accessToken, "list_movements", { status: "incomplete" })
    ).json();
    expect(unreconciled.items.map((movement: { id: string }) => movement.id)).toContain(movementId);

    const created = await callMcpTool(accessToken, "create_activity", {
      name: "Bakery",
      date: "2026-01-15",
      amount: 42.5,
      fromAccount: user.bankAccountId,
      toAccount: user.expenseAccountId,
      movement: { id: movementId, amount: -42.5 },
    });
    expect(created.isError).toBe(false);
    const activity = created.json();
    expect(activity.name).toBe("Bakery");

    // create_activity can pin the amount to a fund directly.
    const fundId = await createFund(user, "Groceries");
    const funded = await callMcpTool(accessToken, "create_activity", {
      name: "Supermarket",
      date: "2026-01-17",
      amount: 30,
      fromAccount: user.bankAccountId,
      toAccount: user.expenseAccountId,
      fundMoves: [{ fromFund: fundId, amount: 30 }],
    });
    expect(funded.isError).toBe(false);
    const fundedTransactions = await queryActivityFundMoves(user, funded.json().id);
    expect(fundedTransactions).toHaveLength(1);
    expect(fundedTransactions[0]?.fundMoves).toEqual([
      expect.objectContaining({ fromFund: fundId, toFund: null, amount: 30 }),
    ]);

    // Read tools echo the fund legs back on the activity's transactions.
    const listed = (
      await callMcpTool(accessToken, "list_activities", { search: "Supermarket" })
    ).json();
    const listedActivity = listed.items.find(
      (item: { name: string }) => item.name === "Supermarket",
    );
    expect(listedActivity.transactions[0].fundMoves).toEqual([
      expect.objectContaining({ fromFund: fundId, toFund: null, amount: 30 }),
    ]);

    // Fund legs over the transaction amount are rejected.
    const overAllocated = await callMcpTool(accessToken, "create_activity", {
      name: "Too much",
      date: "2026-01-18",
      amount: 10,
      fromAccount: user.bankAccountId,
      toAccount: user.expenseAccountId,
      fundMoves: [{ fromFund: fundId, amount: 20 }],
    });
    expect(overAllocated.isError).toBe(true);

    const invalidMcpTemplate = await callMcpTool(accessToken, "create_transaction_template", {
      name: "Invalid MCP split",
      transactions: [
        {
          amount: 1,
          fromAccount: user.bankAccountId,
          toAccount: user.expenseAccountId,
          fundMoves: [{ id: crypto.randomUUID(), amount: 0.5 }],
        },
      ],
    });
    expect(invalidMcpTemplate.isError).toBe(true);
    expect(invalidMcpTemplate.text).toContain("fromFund or toFund");

    const mcpTemplate = await callMcpTool(accessToken, "create_transaction_template", {
      name: "MCP split",
      transactions: [0.5, 0.5].map((amount) => ({
        amount,
        fromAccount: user.bankAccountId,
        toAccount: user.expenseAccountId,
        fundMoves: [],
      })),
    });
    expect(mcpTemplate.isError).toBe(false);
    const templateId = mcpTemplate.json().id as string;

    const renamedTemplate = await callMcpTool(accessToken, "update_transaction_template", {
      id: templateId,
      name: "MCP even split",
    });
    expect(renamedTemplate.isError).toBe(false);
    const fetchedTemplate = await callMcpTool(accessToken, "get_transaction_template", {
      id: templateId,
    });
    expect(fetchedTemplate.json().name).toBe("MCP even split");

    const fromTemplate = await callMcpTool(accessToken, "create_activity", {
      name: "MCP template activity",
      date: "2026-01-19",
      amount: 80,
      templateId,
    });
    expect(fromTemplate.isError).toBe(false);
    expect(
      fromTemplate.json().transactions.map((transaction: { amount: number }) => transaction.amount),
    ).toEqual([40, 40]);

    const appliedTemplate = await callMcpTool(accessToken, "apply_transaction_template", {
      activityId: fromTemplate.json().id,
      templateId,
      amount: 100,
    });
    expect(appliedTemplate.isError).toBe(false);
    expect(
      appliedTemplate.json().map((transaction: { amount: number }) => transaction.amount),
    ).toEqual([50, 50]);

    const listedTemplates = await callMcpTool(accessToken, "list_transaction_templates", {
      search: "even split",
    });
    expect(listedTemplates.json().items.map((template: { id: string }) => template.id)).toContain(
      templateId,
    );
    const deletedTemplate = await callMcpTool(accessToken, "delete_transaction_template", {
      id: templateId,
    });
    expect(deletedTemplate.isError).toBe(false);

    const { movements } = await queryMovements(user);
    const movement = movements.find((m) => m.id === movementId);
    expect(movement?.status).toBe("completed");
    expect(movement?.activities.map((link) => link.activity)).toEqual([activity.id]);

    // A movement can also be created over MCP and reconciled in the same call.
    const createdMovement = await callMcpTool(accessToken, "create_movement", {
      name: "CB SNACK",
      date: "2026-01-16",
      amount: -5.5,
      account: user.bankAccountId,
      activity: { id: activity.id, amount: -5.5 },
    });
    expect(createdMovement.isError).toBe(false);
    expect(createdMovement.json().status).toBe("completed");
    const { movements: afterMovements } = await queryMovements(user);
    const snack = afterMovements.find((m) => m.name === "CB SNACK");
    expect(snack?.status).toBe("completed");
    expect(snack?.activities.map((link) => link.activity)).toEqual([activity.id]);

    // Writes are attributed to the OAuth client in the sync events.
    const { events } = await queryEvents(user);
    expect(events.some((event) => event.clientId === `mcp-${client.clientId}`)).toBe(true);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining([
        "createTransactionTemplate",
        "updateTransactionTemplate",
        "deleteTransactionTemplate",
      ]),
    );

    // Refresh tokens keep the client connected.
    const refreshed = await fetch(`${baseUrl}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: client.clientId,
        resource: MCP_RESOURCE,
      }),
    });
    expect(refreshed.status).toBe(200);
    const { access_token } = (await refreshed.json()) as { access_token: string };
    expect((await mcpRequest(access_token, "tools/list")).status).toBe(200);
  });

  it("only exposes read tools without the write scope", async () => {
    const user = await createUser();
    const client = await registerMcpClient();
    const { accessToken } = await authorizeMcpClient(user, client, "maille:read");

    const tools = await mcpRequest(accessToken, "tools/list");
    const toolNames = (tools.body.result.tools as { name: string }[]).map((tool) => tool.name);
    expect(toolNames).toContain("list_activities");
    expect(toolNames).toContain("list_views");
    expect(toolNames).toContain("list_transaction_templates");
    expect(toolNames).toContain("get_transaction_template");
    expect(toolNames).not.toContain("create_transaction_template");
    expect(toolNames).not.toContain("apply_transaction_template");
    expect(toolNames).not.toContain("create_movement");
    expect(toolNames).not.toContain("create_activity");
    expect(toolNames).not.toContain("create_account");
    expect(toolNames).not.toContain("delete_activity");
    expect(toolNames).not.toContain("add_transaction");
    expect(toolNames).not.toContain("create_fund");
    expect(toolNames).not.toContain("create_asset");
    expect(toolNames).not.toContain("create_investment");
    expect(toolNames).not.toContain("create_contact");
    expect(toolNames).not.toContain("share_activity");
    expect(toolNames).not.toContain("reconcile_movement");
  });

  it("never exposes another user's ledger", async () => {
    const owner = await createUser();
    const intruder = await createUser();
    const movementId = await createMovement(owner, "PRIVATE", -10);

    const client = await registerMcpClient();
    const { accessToken } = await authorizeMcpClient(intruder, client, "maille:read maille:write");

    const movements = (await callMcpTool(accessToken, "list_movements", {})).json();
    expect(movements.total).toBe(0);

    const reconcile = await callMcpTool(accessToken, "reconcile_movement", {
      movement: movementId,
      activity: crypto.randomUUID(),
      amount: -10,
    });
    expect(reconcile.isError).toBe(true);
    expect(reconcile.text).toContain("Movement not found");
  });

  it.skip("can create activity subcategory via MCP", async () => {
    const user = await createUser();
    const client = await registerMcpClient();
    const { accessToken } = await authorizeMcpClient(user, client, "maille:read maille:write");

    // Get existing categories from ledger overview
    const overview = await callMcpTool(accessToken, "get_ledger_overview", {});
    expect(overview.isError).toBe(false);
    const overviewData = overview.json();
    expect(overviewData.activityCategories).toBeDefined();
    expect(overviewData.activityCategories.length).toBeGreaterThan(0);

    // Use the first category that has an id
    const category = overviewData.activityCategories.find((c: { id: string }) => c.id);
    expect(category).toBeDefined();
    const categoryId = category.id;

    // Count existing subcategories for this category
    const initialSubcategories =
      overviewData.activitySubcategories?.filter(
        (s: { category: string }) => s.category === categoryId,
      ) ?? [];
    const initialCount = initialSubcategories.length;

    // Create a subcategory under the existing category
    const subcategory = await callMcpTool(accessToken, "create_activity_subcategory", {
      name: "TestSubcategory" + Date.now(), // Unique name to avoid conflicts
      category: categoryId,
    });
    expect(subcategory.isError).toBe(false);
    const subcategoryData = subcategory.json();
    expect(subcategoryData.name).toContain("TestSubcategory");
    expect(subcategoryData.category).toBe(categoryId);

    // Verify it appears in ledger overview
    const overview2 = await callMcpTool(accessToken, "get_ledger_overview", {});
    expect(overview2.isError).toBe(false);
    const overviewData2 = overview2.json();
    expect(overviewData2.activitySubcategories).toBeDefined();
    const subcategoriesAfter =
      overviewData2.activitySubcategories?.filter(
        (s: { category: string }) => s.category === categoryId,
      ) ?? [];
    // Should have one more subcategory for this category
    expect(subcategoriesAfter.length).toBe(initialCount + 1);
  });
});
