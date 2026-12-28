import {
  text,
  pgTable,
  index,
  serial,
  timestamp,
  boolean,
  pgEnum,
  real,
  integer,
  jsonb,
  unique,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { AccountType, type AssetDepreciationMethod } from "@maille/core/accounts";
import type { ActivityType } from "@maille/core/activities";
import type { BudgetPeriod } from "@maille/core/budgets";
import type { SerializedHistoryEntry } from "@maille/core/history";
import { DEFAULT_FUND_COLOR } from "@maille/core/funds";
import type { TransactionFundMove } from "@/api/funds/types";
import type { TransactionTemplateTransaction } from "@maille/core/transactions";
import type { SyncEvent } from "@maille/core/sync";
import type { ViewResource } from "@maille/core/views";
import { relations } from "drizzle-orm";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  currency: text("currency").notNull().default("EUR"),
  startingDate: timestamp("starting_date", { mode: "date" }),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const deviceCode = pgTable("device_code", {
  id: text("id").primaryKey(),
  deviceCode: text("device_code").notNull(),
  userCode: text("user_code").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  clientId: text("client_id"),
  scope: text("scope"),
  status: text("status").notNull(),
  expiresAt: timestamp("expires_at", { precision: 6 }).notNull(),
  lastPolledAt: timestamp("last_polled_at", { precision: 6 }),
  pollingInterval: integer("polling_interval"),
  createdAt: timestamp("created_at", { precision: 6 }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { precision: 6 }).notNull().defaultNow(),
});

// Signing keys of the Better Auth JWT plugin (OAuth access and ID tokens).
export const jwks = pgTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
  createdAt: timestamp("created_at").notNull(),
  expiresAt: timestamp("expires_at"),
  alg: text("alg"),
  crv: text("crv"),
});

// OAuth 2.1 provider tables (MCP clients such as Vibe, Claude and ChatGPT).
export const oauthClient = pgTable(
  "oauth_client",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id").notNull().unique(),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    disabled: boolean("disabled").default(false),
    skipConsent: boolean("skip_consent"),
    enableEndSession: boolean("enable_end_session"),
    subjectType: text("subject_type"),
    scopes: text("scopes").array(),
    clientCredentialsScopes: text("client_credentials_scopes").array().default([]),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts").array(),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: text("redirect_uris").array().notNull(),
    postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text("jwks"),
    jwksUri: text("jwks_uri"),
    grantTypes: text("grant_types").array(),
    responseTypes: text("response_types").array(),
    requirePKCE: boolean("require_pkce"),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
    referenceId: text("reference_id"),
    metadata: jsonb("metadata"),
  },
  (table) => [index("oauth_client_user_id_idx").on(table.userId)],
);

export const oauthResource = pgTable("oauth_resource", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("access_token_ttl"),
  refreshTokenTtl: integer("refresh_token_ttl"),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: text("allowed_scopes").array(),
  customClaims: jsonb("custom_claims"),
  dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required").default(false),
  disabled: boolean("disabled").default(false),
  createdAt: timestamp("created_at"),
  updatedAt: timestamp("updated_at"),
  policyVersion: integer("policy_version").default(1),
  metadata: jsonb("metadata"),
});

export const oauthClientResource = pgTable(
  "oauth_client_resource",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at"),
  },
  (table) => [
    index("oauth_client_resource_client_id_idx").on(table.clientId),
    index("oauth_client_resource_resource_id_idx").on(table.resourceId),
    unique("oauth_client_resource_client_id_resource_id_unique").on(
      table.clientId,
      table.resourceId,
    ),
  ],
);

export const oauthRefreshToken = pgTable(
  "oauth_refresh_token",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => session.id, { onDelete: "set null" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull(),
    revoked: timestamp("revoked"),
    rotatedAt: timestamp("rotated_at"),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at"),
    authTime: timestamp("auth_time"),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (table) => [
    index("oauth_refresh_token_client_id_idx").on(table.clientId),
    index("oauth_refresh_token_session_id_idx").on(table.sessionId),
    index("oauth_refresh_token_user_id_idx").on(table.userId),
    index("oauth_refresh_token_authorization_code_id_idx").on(table.authorizationCodeId),
  ],
);

export const oauthAccessToken = pgTable(
  "oauth_access_token",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => session.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    refreshId: text("refresh_id").references(() => oauthRefreshToken.id, {
      onDelete: "cascade",
    }),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull(),
    revoked: timestamp("revoked"),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (table) => [
    index("oauth_access_token_client_id_idx").on(table.clientId),
    index("oauth_access_token_session_id_idx").on(table.sessionId),
    index("oauth_access_token_user_id_idx").on(table.userId),
    index("oauth_access_token_authorization_code_id_idx").on(table.authorizationCodeId),
    index("oauth_access_token_refresh_id_idx").on(table.refreshId),
  ],
);

export const oauthConsent = pgTable(
  "oauth_consent",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    scopes: text("scopes").array().notNull(),
    createdAt: timestamp("created_at").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [
    index("oauth_consent_client_id_idx").on(table.clientId),
    index("oauth_consent_user_id_idx").on(table.userId),
  ],
);

export const oauthClientAssertion = pgTable("oauth_client_assertion", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const activities = pgTable("activities", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  date: timestamp("date", { mode: "date" }).notNull(),
  description: text("description"),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  category: text("category").references(() => activityCategories.id, { onDelete: "set null" }),
  subcategory: text("subcategory").references(() => activitySubcategories.id, {
    onDelete: "set null",
  }),
  project: text("project").references(() => projects.id, { onDelete: "set null" }),
  // The depreciation schedule the activity was generated by, if any:
  // the plan owns its future activities, past ones keep the link as provenance.
  depreciation: text("depreciation").references(() => assetDepreciations.id, {
    onDelete: "set null",
  }),
  history: jsonb("history").$type<SerializedHistoryEntry[]>().notNull().default([]),
});

export const activitiesSharing = pgTable("activities_sharing", {
  id: text("id").primaryKey(),
  sharingId: text("sharing_id").notNull(),
  role: text("role").notNull().$type<"primary" | "secondary">(),
  activity: text("activity")
    .notNull()
    .references(() => activities.id, { onDelete: "cascade" }),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const activityCategories = pgTable("activity_categories", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  emoji: text("emoji"),
  color: text("color"),
});

export const activitySubcategories = pgTable("activity_subcategories", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category")
    .notNull()
    .references(() => activityCategories.id, { onDelete: "cascade" }),
  emoji: text("emoji"),
  color: text("color"),
});

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  emoji: text("emoji"),
  startDate: timestamp("start_date", { mode: "date" }),
  endDate: timestamp("end_date", { mode: "date" }),
});

// A position held in an investment account: units of a security, fund,
// coin, or a whole-position product at quantity 1. The ledger tracks
// the account's cash flows; quantity is the valuation layer's input.
export const investments = pgTable("investments", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  symbol: text("symbol"),
  description: text("description"),
  initialQuantity: real("initial_quantity").notNull().default(0),
  // The position's opening unit price: in effect until the first dated
  // observation. Null means the position starts unpriced.
  initialPrice: real("initial_price"),
});

// A dated observation of an investment's unit price. One price per day:
// adding a price for an existing date replaces it. The series is the
// valuation layer; it never books into the ledger.
export const investmentPrices = pgTable(
  "investment_prices",
  {
    id: text("id").primaryKey(),
    user: text("user")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    investment: text("investment")
      .notNull()
      .references(() => investments.id, { onDelete: "cascade" }),
    date: timestamp("date", { mode: "date" }).notNull(),
    price: real("price").notNull(),
  },
  (table) => [unique("investment_prices_investment_date_key").on(table.investment, table.date)],
);

export const transactions = pgTable("transactions", {
  id: text("id").primaryKey(),
  activity: text("activity")
    .notNull()
    .references(() => activities.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
  fromAccount: text("from_account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  fromAsset: text("from_asset").references(() => assets.id, { onDelete: "set null" }),
  fromCounterparty: text("from_counterparty").references(() => counterparties.id, {
    onDelete: "set null",
  }),
  // The investment this leg's money belongs to, with the units it
  // moves: a buy labels the to-leg, a sell the from-leg. Provenance
  // for the money; units derive the position's held quantity.
  fromInvestment: text("from_investment").references(() => investments.id, {
    onDelete: "set null",
  }),
  fromQuantity: real("from_quantity"),
  toAccount: text("to_account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  toAsset: text("to_asset").references(() => assets.id, { onDelete: "set null" }),
  toCounterparty: text("to_counterparty").references(() => counterparties.id, {
    onDelete: "set null",
  }),
  toInvestment: text("to_investment").references(() => investments.id, {
    onDelete: "set null",
  }),
  toQuantity: real("to_quantity"),
  // The transaction's fund legs, stored with it: fund money always has an
  // account-side location through its transaction. There is no separate
  // fund move collection — a leg exists only as part of its transaction.
  fundMoves: jsonb("fund_moves").$type<TransactionFundMove[]>(),
});

export const accountTypeEnum = pgEnum("account_type", AccountType);

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: accountTypeEnum("type").notNull(),
  startingBalance: real("starting_balance").notNull().default(0),
  startingCashBalance: real("starting_cash_balance").notNull().default(0),
  default: boolean("default").notNull().default(false),
  movements: boolean("movements").notNull().default(false),
  // The fund new transactions on this account classify into; null means
  // no default, so new money on the account stays untracked.
  defaultFund: text("default_fund").references((): AnyPgColumn => funds.id, {
    onDelete: "set null",
  }),
});

export const accountsSharing = pgTable("accounts_sharing", {
  id: text("id").primaryKey(),
  sharingId: text("sharing_id").notNull(),
  role: text("role").notNull().$type<"primary" | "secondary">(),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  proportion: real("proportion").notNull(),
});

export const assets = pgTable("assets", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  location: text("location"),
});

// A dated observation of an asset's estimated value, an appraisal or
// trusted comp. The valuation layer: displayed next to the asset's
// ledger book value, never booked into it.
export const assetValuations = pgTable(
  "asset_valuations",
  {
    id: text("id").primaryKey(),
    user: text("user")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    asset: text("asset")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    date: timestamp("date", { mode: "date" }).notNull(),
    value: real("value").notNull(),
  },
  (table) => [unique("asset_valuations_asset_date_key").on(table.asset, table.date)],
);

export const assetDepreciations = pgTable("asset_depreciations", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  // One schedule per asset: creating a new one replaces the old.
  asset: text("asset")
    .notNull()
    .references(() => assets.id, { onDelete: "cascade" })
    .unique(),
  method: text("method").notNull().$type<AssetDepreciationMethod>(),
  basis: real("basis").notNull(),
  months: integer("months").notNull(),
  startMonth: timestamp("start_month", { mode: "date" }).notNull(),
  expenseAccount: text("expense_account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  category: text("category").references(() => activityCategories.id, {
    onDelete: "set null",
  }),
  subcategory: text("subcategory").references(() => activitySubcategories.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const movements = pgTable("movements", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  date: timestamp("date", { mode: "date" }).notNull(),
  amount: real("amount").notNull(),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  history: jsonb("history").$type<SerializedHistoryEntry[]>().notNull().default([]),
});

export const movementsActivities = pgTable("movements_activities", {
  id: text("id").primaryKey(),
  activity: text("activity")
    .notNull()
    .references(() => activities.id, { onDelete: "cascade" }),
  movement: text("movement")
    .notNull()
    .references(() => movements.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
});

export const counterparties = pgTable("counterparties", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  contact: text("contact").references(() => user.id, { onDelete: "set null" }),
  initialBalance: real("initial_balance"),
});

export const funds = pgTable("funds", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color").notNull().default(DEFAULT_FUND_COLOR),
  startDate: timestamp("start_date", { mode: "date" }),
  endDate: timestamp("end_date", { mode: "date" }),
  // Self-reference: null is a root fund. Cycles are prevented at the
  // mutation layer; the FK is a set-null backstop, never a cascade (deleting
  // a parent must not delete its children).
  parentFund: text("parent_fund").references((): AnyPgColumn => funds.id, {
    onDelete: "set null",
  }),
});

// A fund's opening allocations: at the fund's start date, this much of the
// account's balance belongs to the fund. The date is derived from the fund
// (start date, falling back to the user's starting date), never stored.
export const fundAllocations = pgTable("fund_allocations", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  fund: text("fund")
    .notNull()
    .references(() => funds.id, { onDelete: "cascade" }),
  account: text("account")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
});

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull().$type<SyncEvent["type"]>(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at").notNull(),
  clientId: text("client_id").notNull(),
});

export const contacts = pgTable("contacts", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  contact: text("contact")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull(),
});

// A user-defined table view: settings and filters over one resource,
// attached to a scope (a page, month, account or fund). The config is
// stored as a JSON string; its shape is validated by the client.
export const views = pgTable("views", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  scope: text("scope").notNull(),
  resource: text("resource").notNull().$type<ViewResource>(),
  config: text("config").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const transactionTemplates = pgTable("transaction_templates", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  transactions: jsonb("transactions")
    .$type<TransactionTemplateTransaction[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

// A budget watches one activity type (the measure) with an optional category
// filter. It never books into the ledger: progress derives from activities.
export const budgets = pgTable("budgets", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull().$type<ActivityType>(),
  // Deleting a category deletes its budgets rather than silently widening
  // them to the whole type.
  category: text("category").references(() => activityCategories.id, {
    onDelete: "cascade",
  }),
  period: text("period").notNull().$type<BudgetPeriod>(),
  // 1 = reset each period, N = rolling window of N periods, null = carry
  // over indefinitely.
  carryoverWindow: integer("carryover_window"),
  startDate: timestamp("start_date", { mode: "date" }).notNull(),
  endDate: timestamp("end_date", { mode: "date" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

// Effective-dated amount steps. One level per budget and effective date:
// adding a level for an existing date replaces it.
export const budgetLevels = pgTable(
  "budget_levels",
  {
    id: text("id").primaryKey(),
    user: text("user")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    budget: text("budget")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    amount: real("amount").notNull(),
    effectiveFrom: timestamp("effective_from", { mode: "date" }).notNull(),
  },
  (table) => [
    unique("budget_levels_budget_effective_from_key").on(table.budget, table.effectiveFrom),
  ],
);

// One-off amounts for a single period (identified by its start). One
// override per budget and period: setting one for an existing period
// replaces it.
export const budgetOverrides = pgTable(
  "budget_overrides",
  {
    id: text("id").primaryKey(),
    user: text("user")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    budget: text("budget")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    periodStart: timestamp("period_start", { mode: "date" }).notNull(),
    amount: real("amount").notNull(),
  },
  (table) => [
    unique("budget_overrides_budget_period_start_key").on(table.budget, table.periodStart),
  ],
);

// Manual balance corrections on rolling budgets, stored as deltas so they
// behave correctly inside sliding windows.
export const budgetAdjustments = pgTable("budget_adjustments", {
  id: text("id").primaryKey(),
  user: text("user")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  budget: text("budget")
    .notNull()
    .references(() => budgets.id, { onDelete: "cascade" }),
  date: timestamp("date", { mode: "date" }).notNull(),
  delta: real("delta").notNull(),
  note: text("note"),
});
