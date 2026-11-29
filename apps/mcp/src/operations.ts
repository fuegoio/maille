import { z } from "zod";

export interface OperationArg {
  name: string;
  gqlType: string;
  schema: z.ZodTypeAny;
  description?: string;
}

export interface Operation {
  name: string;
  kind: "query" | "mutation";
  description: string;
  args: OperationArg[];
  selection: string;
}

const arg = (
  name: string,
  gqlType: string,
  schema: z.ZodTypeAny,
  description?: string,
): OperationArg => ({ name, gqlType, schema, description });

const str = (description?: string) => z.string().describe(description ?? "String value");
const optStr = (description?: string) =>
  z
    .string()
    .nullish()
    .describe(description ?? "Optional string value");
const num = (description?: string) => z.number().describe(description ?? "Numeric value");
const optNum = (description?: string) =>
  z
    .number()
    .nullish()
    .describe(description ?? "Optional numeric value");
const int = (description?: string) =>
  z
    .number()
    .int()
    .describe(description ?? "Integer value");
const optInt = (description?: string) =>
  z
    .number()
    .int()
    .nullish()
    .describe(description ?? "Optional integer value");
const optBool = (description?: string) =>
  z
    .boolean()
    .nullish()
    .describe(description ?? "Optional boolean value");
const date = (description?: string) =>
  z.string().describe(description ?? "ISO 8601 date, e.g. 2025-01-31 (YYYY-MM-DD)");
const optDate = (description?: string) =>
  z
    .string()
    .nullish()
    .describe(description ?? "Optional ISO 8601 date, e.g. 2025-01-31 (YYYY-MM-DD)");

const newId = () =>
  z.string().describe("Client-generated UUID for the new entity (e.g. via crypto.randomUUID())");
const existingId = (what: string) =>
  z
    .string()
    .min(8)
    .describe(
      `ID of the ${what}. Accepts a full UUID or a unique prefix of at least 8 characters.`,
    );

const ACCOUNT_TYPES = [
  "bank_account",
  "investment_account",
  "cash",
  "liabilities",
  "assets",
  "expense",
  "revenue",
] as const;
const VIEW_RESOURCES = ["activities", "movements", "transactions"] as const;
const WORKFLOW_STATUSES = [
  "queued",
  "running",
  "pending",
  "succeeded",
  "failed",
  "cancelled",
] as const;

const fundMoveInput = z.object({
  id: newId(),
  amount: num("Amount moved between funds"),
  fromFund: optStr("Source fund ID"),
  toFund: optStr("Destination fund ID"),
  note: optStr("Free-form note"),
});

const transactionInput = z.object({
  id: newId(),
  amount: num("Transaction amount"),
  fromAccount: str("Source account ID"),
  toAccount: str("Destination account ID"),
  fromAsset: optStr("Source asset ID"),
  toAsset: optStr("Destination asset ID"),
  fromCounterparty: optStr("Source counterparty ID"),
  toCounterparty: optStr("Destination counterparty ID"),
  fromInvestment: optStr("Source investment ID"),
  toInvestment: optStr("Destination investment ID"),
  fromQuantity: optNum("Quantity of asset/investment moved"),
  toQuantity: optNum("Quantity received"),
  fundMoves: z
    .array(fundMoveInput)
    .nullish()
    .describe("Fund-to-fund moves attached to the transaction"),
});

const activityMovementInput = z.object({
  id: newId(),
  movement: str("Movement ID this activity reconciles"),
  amount: num("Amount of the movement allocated to this activity"),
});

const fundAllocationInput = z.object({
  id: newId(),
  account: str("Account ID the allocation lives on"),
  amount: num("Allocated amount"),
});

const ACCOUNT_SELECTION = `{
  id name type default startingBalance startingCashBalance movements
  sharing { role sharedWith proportion }
}`;

const HISTORY_SELECTION = `{
  id entityType entityId action changes subject clientId user createdAt
}`;

const TRANSACTION_SELECTION = `{
  id amount
  fromAccount toAccount fromAsset toAsset fromCounterparty toCounterparty
  fromInvestment toInvestment fromQuantity toQuantity
  fundMoves { id amount date fromFund toFund note transaction }
}`;

const ACTIVITY_SELECTION = `{
  id name description date category subcategory project depreciation status amount types
  amounts { asset expense investment neutral revenue }
  transactions ${TRANSACTION_SELECTION}
  movements { id movement amount }
  sharing { user liability accounts { account amount } }
  history ${HISTORY_SELECTION}
}`;

const WORKFLOW_SELECTION = `{
  id movement status trigger error result attempts createdAt updatedAt
  messages { id role content optionId createdAt options { id label } }
}`;

const MOVEMENT_SELECTION = `{
  id name date amount account status
  activities { id activity amount }
  history ${HISTORY_SELECTION}
  workflow ${WORKFLOW_SELECTION}
}`;

const ACCOUNT_SHARING_SELECTION = `{ user liability accounts { account amount } }`;

const operation = (
  name: string,
  kind: "query" | "mutation",
  description: string,
  args: OperationArg[],
  selection: string,
): Operation => ({ name, kind, description, args, selection });

const read = (name: string, description: string, args: OperationArg[], selection: string) =>
  operation(name, "query", description, args, selection);

const action = (name: string, description: string, args: OperationArg[], selection: string) =>
  operation(name, "mutation", description, args, selection);

export const operations: Operation[] = [
  // ── Reads ──────────────────────────────────────────────────────────────
  read(
    "accounts",
    "List all accounts of the current user, including sharing configuration.",
    [],
    ACCOUNT_SELECTION,
  ),
  read(
    "activities",
    "List all activities with their transactions, reconciled movements, derived amounts/status, sharing liability, and history.",
    [],
    ACTIVITY_SELECTION,
  ),
  read("activityCategories", "List all activity categories.", [], `{ id name emoji }`),
  read(
    "activitySubcategories",
    "List all activity subcategories.",
    [],
    `{ id name emoji category }`,
  ),
  read(
    "assetDepreciations",
    "List all asset depreciation schedules.",
    [],
    `{ id asset method basis months startMonth expenseAccount category subcategory }`,
  ),
  read("assetValuations", "List all asset valuations.", [], `{ id asset date value }`),
  read("assets", "List all assets.", [], `{ id name account description location }`),
  read(
    "contacts",
    "List all contacts (other Maille users you share with).",
    [],
    `{ id createdAt contact { id name email image } }`,
  ),
  read(
    "counterparties",
    "List all counterparties (people/entities you owe or are owed by).",
    [],
    `{ id name account contact description initialBalance }`,
  ),
  read(
    "events",
    "Catch up on sync events created after `lastSync` (Unix timestamp in seconds), excluding events emitted by the current session.",
    [
      arg(
        "lastSync",
        "Float!",
        num("Unix timestamp in seconds; only events created after this time are returned"),
      ),
    ],
    `{ type payload createdAt clientId user }`,
  ),
  read(
    "fundAllocations",
    "List all fund allocations across accounts.",
    [],
    `{ id fund account amount }`,
  ),
  read("funds", "List all funds.", [], `{ id name color parentFund startDate endDate }`),
  read("investmentPrices", "List all investment prices.", [], `{ id investment date price }`),
  read(
    "investments",
    "List all investments held in investment accounts.",
    [],
    `{ id name symbol account description initialPrice initialQuantity }`,
  ),
  read(
    "movements",
    "List all bank movements with reconciliation status, linked activities, history, and attached workflow.",
    [],
    MOVEMENT_SELECTION,
  ),
  read("projects", "List all projects.", [], `{ id name emoji startDate endDate }`),
  read(
    "views",
    "List all saved views (stored table configurations per resource).",
    [],
    `{ id name scope resource config createdAt }`,
  ),
  read(
    "workflows",
    "List movement workflows (AI reconciliation assistants), optionally filtered by status.",
    [
      arg(
        "statuses",
        "[String!]",
        z
          .array(z.enum(WORKFLOW_STATUSES))
          .nullish()
          .describe("Only return workflows with one of these statuses"),
      ),
    ],
    WORKFLOW_SELECTION,
  ),

  // ── Accounts ───────────────────────────────────────────────────────────
  action(
    "createAccount",
    "Create a new account.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Account name")),
      arg("type", "String!", z.enum(ACCOUNT_TYPES).describe("Account type")),
      arg("startingBalance", "Float", optNum("Starting balance of the account")),
      arg(
        "startingCashBalance",
        "Float",
        optNum("Starting cash balance (only for accounts with movements enabled)"),
      ),
      arg("movements", "Boolean", optBool("Whether this account tracks bank movements")),
    ],
    ACCOUNT_SELECTION,
  ),
  action(
    "updateAccount",
    "Update an existing account.",
    [
      arg("id", "String!", existingId("account")),
      arg("name", "String", optStr("New account name")),
      arg("startingBalance", "Float", optNum("New starting balance")),
      arg("startingCashBalance", "Float", optNum("New starting cash balance")),
      arg("movements", "Boolean", optBool("Whether this account tracks bank movements")),
    ],
    ACCOUNT_SELECTION,
  ),
  action(
    "deleteAccount",
    "Delete an account.",
    [arg("id", "String!", existingId("account"))],
    `{ id success }`,
  ),
  action(
    "shareAccount",
    "Share an account with a contact: duplicates the account to the contact's ledger and links both with a 50/50 sharing record.",
    [
      arg("id", "String!", existingId("account")),
      arg(
        "userId",
        "String!",
        str("User ID of the contact to share with (must be one of your contacts)"),
      ),
    ],
    ACCOUNT_SELECTION,
  ),

  // ── Activities ─────────────────────────────────────────────────────────
  action(
    "createActivity",
    "Create a new activity, optionally with transactions and a reconciled movement in one call.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Activity name")),
      arg("date", "Date!", date("Date of the activity")),
      arg("description", "String", optStr("Free-form description")),
      arg("category", "String", optStr("Activity category ID")),
      arg("subcategory", "String", optStr("Activity subcategory ID")),
      arg("project", "String", optStr("Project ID")),
      arg(
        "movement",
        "ActivityMovementInput",
        activityMovementInput.nullish().describe("Movement reconciled by this activity"),
      ),
      arg(
        "transactions",
        "[TransactionInput!]",
        z
          .array(transactionInput)
          .nullish()
          .describe("Initial double-entry transactions of the activity"),
      ),
    ],
    ACTIVITY_SELECTION,
  ),
  action(
    "updateActivity",
    "Update an existing activity's metadata (name, date, description, category, subcategory, project).",
    [
      arg("id", "String!", existingId("activity")),
      arg("name", "String", optStr("New name")),
      arg("date", "Date", optDate("New date")),
      arg("description", "String", optStr("New description")),
      arg("category", "String", optStr("New category ID")),
      arg("subcategory", "String", optStr("New subcategory ID")),
      arg("project", "String", optStr("New project ID")),
    ],
    ACTIVITY_SELECTION,
  ),
  action(
    "deleteActivity",
    "Delete an activity and its transactions.",
    [arg("id", "String!", existingId("activity"))],
    `{ id success }`,
  ),
  action(
    "shareActivity",
    "Share an activity with a contact: computes the sharing/liability split between both users.",
    [
      arg("id", "String!", existingId("activity")),
      arg(
        "userId",
        "String!",
        str("User ID of the contact to share with (must be one of your contacts)"),
      ),
    ],
    ` ${ACCOUNT_SHARING_SELECTION}`,
  ),
  action(
    "addTransaction",
    "Add a double-entry transaction to an existing activity. Exactly one of from/to side must be a non-account entity (asset, counterparty, investment) for non-neutral types.",
    [
      arg("activityId", "String!", existingId("activity")),
      arg("id", "String!", newId()),
      arg("amount", "Float!", num("Transaction amount")),
      arg("fromAccount", "String!", str("Source account ID")),
      arg("toAccount", "String!", str("Destination account ID")),
      arg("fromAsset", "String", optStr("Source asset ID")),
      arg("toAsset", "String", optStr("Destination asset ID")),
      arg("fromCounterparty", "String", optStr("Source counterparty ID")),
      arg("toCounterparty", "String", optStr("Destination counterparty ID")),
      arg("fromInvestment", "String", optStr("Source investment ID")),
      arg("toInvestment", "String", optStr("Destination investment ID")),
      arg("fromQuantity", "Float", optNum("Quantity moved out")),
      arg("toQuantity", "Float", optNum("Quantity received")),
      arg(
        "fundMoves",
        "[FundMoveInput!]",
        z.array(fundMoveInput).nullish().describe("Fund-to-fund moves attached to the transaction"),
      ),
    ],
    TRANSACTION_SELECTION,
  ),
  action(
    "updateTransaction",
    "Update a transaction of an activity. Only provided fields are changed.",
    [
      arg("activityId", "String!", existingId("activity")),
      arg("id", "String!", existingId("transaction")),
      arg("amount", "Float", optNum("New amount")),
      arg("fromAccount", "String", optStr("New source account ID")),
      arg("toAccount", "String", optStr("New destination account ID")),
      arg("fromAsset", "String", optStr("New source asset ID")),
      arg("toAsset", "String", optStr("New destination asset ID")),
      arg("fromCounterparty", "String", optStr("New source counterparty ID")),
      arg("toCounterparty", "String", optStr("New destination counterparty ID")),
      arg("fromInvestment", "String", optStr("New source investment ID")),
      arg("toInvestment", "String", optStr("New destination investment ID")),
      arg("fromQuantity", "Float", optNum("New quantity moved out")),
      arg("toQuantity", "Float", optNum("New quantity received")),
      arg(
        "fundMoves",
        "[FundMoveInput!]",
        z.array(fundMoveInput).nullish().describe("Replacement fund moves"),
      ),
    ],
    TRANSACTION_SELECTION,
  ),
  action(
    "deleteTransaction",
    "Delete a transaction from an activity.",
    [
      arg("activityId", "String!", existingId("activity")),
      arg("id", "String!", existingId("transaction")),
    ],
    `{ id success }`,
  ),
  action(
    "createActivityCategory",
    "Create a new activity category.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Category name")),
      arg("emoji", "String", optStr("Category emoji")),
    ],
    `{ id name emoji }`,
  ),
  action(
    "updateActivityCategory",
    "Update an activity category.",
    [
      arg("id", "String!", existingId("category")),
      arg("name", "String!", str("New category name")),
      arg("emoji", "String", optStr("New category emoji")),
    ],
    `{ id name emoji }`,
  ),
  action(
    "deleteActivityCategory",
    "Delete an activity category.",
    [arg("id", "String!", existingId("category"))],
    `{ id success }`,
  ),
  action(
    "createActivitySubCategory",
    "Create a new activity subcategory under a category.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Subcategory name")),
      arg("category", "String!", existingId("parent category")),
      arg("emoji", "String", optStr("Subcategory emoji")),
    ],
    `{ id name emoji category }`,
  ),
  action(
    "updateActivitySubCategory",
    "Update an activity subcategory.",
    [
      arg("id", "String!", existingId("subcategory")),
      arg("name", "String!", str("New subcategory name")),
      arg("emoji", "String", optStr("New subcategory emoji")),
    ],
    `{ id name emoji category }`,
  ),
  action(
    "deleteActivitySubCategory",
    "Delete an activity subcategory.",
    [arg("id", "String!", existingId("subcategory"))],
    `{ id success }`,
  ),

  // ── Movements ──────────────────────────────────────────────────────────
  action(
    "createMovement",
    "Create a bank movement on an account that tracks movements.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Movement label, e.g. the bank's description")),
      arg("date", "Date!", date("Date of the movement")),
      arg("amount", "Float!", num("Signed amount (negative = money out)")),
      arg("account", "String!", existingId("account")),
    ],
    MOVEMENT_SELECTION,
  ),
  action(
    "updateMovement",
    "Update a bank movement. Only provided fields are changed.",
    [
      arg("id", "String!", existingId("movement")),
      arg("name", "String", optStr("New label")),
      arg("date", "Date", optDate("New date")),
      arg("amount", "Float", optNum("New amount")),
      arg("account", "String", optStr("New account ID")),
    ],
    MOVEMENT_SELECTION,
  ),
  action(
    "deleteMovement",
    "Delete a bank movement.",
    [arg("id", "String!", existingId("movement"))],
    `{ id success }`,
  ),
  action(
    "createMovementActivity",
    "Reconcile (part of) a movement with an activity. The movement is 'completed' when the sum of its activity amounts equals its amount.",
    [
      arg("id", "String!", newId()),
      arg("movementId", "String!", existingId("movement")),
      arg("activityId", "String!", existingId("activity")),
      arg("amount", "Float!", num("Amount of the movement allocated to the activity")),
    ],
    `{ id activity amount }`,
  ),
  action(
    "updateMovementActivity",
    "Update the amount of a movement-activity reconciliation link.",
    [
      arg("id", "String!", existingId("movement-activity link")),
      arg("amount", "Float!", num("New allocated amount")),
    ],
    `{ id activity amount }`,
  ),
  action(
    "deleteMovementActivity",
    "Remove a movement-activity reconciliation link.",
    [arg("id", "String!", existingId("movement-activity link"))],
    `{ id success }`,
  ),
  action(
    "extractMovements",
    "Extract a structured list of movements from pasted text or HTML using AI. Nothing is written to the ledger; requires the API to be configured with an LLM key.",
    [arg("text", "String!", str("Raw text or HTML containing movements, e.g. a bank statement"))],
    `{ dropped movements { name amount date } }`,
  ),

  // ── Projects ───────────────────────────────────────────────────────────
  action(
    "createProject",
    "Create a new project.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Project name")),
      arg("emoji", "String", optStr("Project emoji")),
    ],
    `{ id name emoji startDate endDate }`,
  ),
  action(
    "updateProject",
    "Update a project.",
    [
      arg("id", "String!", existingId("project")),
      arg("name", "String", optStr("New name")),
      arg("emoji", "String", optStr("New emoji")),
      arg("startDate", "Date", optDate("New start date")),
      arg("endDate", "Date", optDate("New end date")),
    ],
    `{ id name emoji startDate endDate }`,
  ),
  action("deleteProject", "Delete a project.", [arg("id", "String!", existingId("project"))], ""),

  // ── Funds ──────────────────────────────────────────────────────────────
  action(
    "createFund",
    "Create a new fund (a labeled envelope of money, independent of accounts).",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Fund name")),
      arg("color", "String", optStr("Display color")),
      arg("parentFund", "String", optStr("Parent fund ID for nested funds")),
      arg("startDate", "Date", optDate("Start date")),
      arg("endDate", "Date", optDate("End date")),
    ],
    `{ id name color parentFund startDate endDate }`,
  ),
  action(
    "updateFund",
    "Update a fund.",
    [
      arg("id", "String!", existingId("fund")),
      arg("name", "String", optStr("New name")),
      arg("color", "String", optStr("New color")),
      arg("parentFund", "String", optStr("New parent fund ID")),
      arg("startDate", "Date", optDate("New start date")),
      arg("endDate", "Date", optDate("New end date")),
    ],
    `{ id name color parentFund startDate endDate }`,
  ),
  action(
    "deleteFund",
    "Delete a fund and its allocations.",
    [arg("id", "String!", existingId("fund"))],
    "",
  ),
  action(
    "setFundAllocations",
    "Replace all allocations of a fund with the submitted rows (replace-all semantics): each allocation assigns an amount of the fund to an account.",
    [
      arg("fund", "String!", existingId("fund")),
      arg(
        "allocations",
        "[FundAllocationInput!]!",
        z.array(fundAllocationInput).describe("The fund's whole opening allocation set"),
      ),
    ],
    `{ id fund account amount }`,
  ),

  // ── Assets ─────────────────────────────────────────────────────────────
  action(
    "createAsset",
    "Create a new asset held on an asset account.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Asset name")),
      arg("account", "String!", existingId("asset account")),
      arg("description", "String", optStr("Free-form description")),
      arg("location", "String", optStr("Physical location")),
    ],
    `{ id name account description location }`,
  ),
  action(
    "updateAsset",
    "Update an asset.",
    [
      arg("id", "String!", existingId("asset")),
      arg("name", "String", optStr("New name")),
      arg("account", "String", optStr("New account ID")),
      arg("description", "String", optStr("New description")),
      arg("location", "String", optStr("New location")),
    ],
    `{ id name account description location }`,
  ),
  action(
    "deleteAsset",
    "Delete an asset.",
    [arg("id", "String!", existingId("asset"))],
    `{ id success }`,
  ),
  action(
    "addAssetValuation",
    "Record the value of an asset at a given date.",
    [
      arg("id", "String!", newId()),
      arg("asset", "String!", existingId("asset")),
      arg("date", "Date!", date("Valuation date")),
      arg("value", "Float!", num("Asset value at that date")),
    ],
    `{ id asset date value }`,
  ),
  action(
    "updateAssetValuation",
    "Update an asset valuation.",
    [
      arg("id", "String!", existingId("valuation")),
      arg("date", "Date", optDate("New date")),
      arg("value", "Float", optNum("New value")),
    ],
    `{ id asset date value }`,
  ),
  action(
    "deleteAssetValuation",
    "Delete an asset valuation.",
    [arg("id", "String!", existingId("valuation"))],
    "",
  ),

  // ── Depreciations ──────────────────────────────────────────────────────
  action(
    "createAssetDepreciation",
    "Create a depreciation schedule for an asset, booked monthly to an expense account.",
    [
      arg("id", "String!", newId()),
      arg("asset", "String!", existingId("asset")),
      arg(
        "method",
        "String!",
        z.enum(["linear"]).describe("Depreciation method (currently only 'linear')"),
      ),
      arg("basis", "Float!", num("Depreciable basis (purchase value)")),
      arg("months", "Int!", int("Number of months over which the asset depreciates")),
      arg("startMonth", "Date!", date("First depreciation month")),
      arg("expenseAccount", "String!", existingId("expense account")),
      arg("category", "String", optStr("Expense category ID")),
      arg("subcategory", "String", optStr("Expense subcategory ID")),
    ],
    `{ id asset method basis months startMonth expenseAccount category subcategory }`,
  ),
  action(
    "updateAssetDepreciation",
    "Update an asset depreciation schedule.",
    [
      arg("id", "String!", existingId("depreciation")),
      arg("basis", "Float", optNum("New basis")),
      arg("months", "Int", optInt("New duration in months")),
      arg("startMonth", "Date", optDate("New start month")),
      arg("expenseAccount", "String", optStr("New expense account ID")),
      arg("category", "String", optStr("New category ID")),
      arg("subcategory", "String", optStr("New subcategory ID")),
    ],
    `{ id asset method basis months startMonth expenseAccount category subcategory }`,
  ),
  action(
    "deleteAssetDepreciation",
    "Delete an asset depreciation schedule.",
    [arg("id", "String!", existingId("depreciation"))],
    `{ id success }`,
  ),

  // ── Counterparties ─────────────────────────────────────────────────────
  action(
    "createCounterparty",
    "Create a counterparty (a person or entity with their own liability account).",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Counterparty name")),
      arg("account", "String!", existingId("liability account")),
      arg("contact", "String", optStr("Contact user ID if the counterparty is also a Maille user")),
      arg("description", "String", optStr("Free-form description")),
      arg("initialBalance", "Float", optNum("Opening balance owed/owing")),
    ],
    `{ id name account contact description initialBalance }`,
  ),
  action(
    "updateCounterparty",
    "Update a counterparty.",
    [
      arg("id", "String!", existingId("counterparty")),
      arg("name", "String", optStr("New name")),
      arg("contact", "String", optStr("New contact user ID")),
      arg("description", "String", optStr("New description")),
      arg("initialBalance", "Float", optNum("New initial balance")),
    ],
    `{ id name account contact description initialBalance }`,
  ),
  action(
    "deleteCounterparty",
    "Delete a counterparty.",
    [arg("id", "String!", existingId("counterparty"))],
    "",
  ),

  // ── Investments ────────────────────────────────────────────────────────
  action(
    "createInvestment",
    "Create a new investment (e.g. a stock) held in an investment account.",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("Investment name")),
      arg("account", "String!", existingId("investment account")),
      arg("description", "String", optStr("Free-form description")),
      arg("symbol", "String", optStr("Ticker symbol, e.g. VWCE.DE")),
      arg("initialQuantity", "Float", optNum("Quantity held at creation")),
      arg("initialPrice", "Float", optNum("Purchase price per unit")),
    ],
    `{ id name symbol account description initialPrice initialQuantity }`,
  ),
  action(
    "updateInvestment",
    "Update an investment.",
    [
      arg("id", "String!", existingId("investment")),
      arg("name", "String", optStr("New name")),
      arg("account", "String", optStr("New account ID")),
      arg("description", "String", optStr("New description")),
      arg("symbol", "String", optStr("New ticker symbol")),
      arg("initialQuantity", "Float", optNum("New initial quantity")),
      arg("initialPrice", "Float", optNum("New initial price")),
    ],
    `{ id name symbol account description initialPrice initialQuantity }`,
  ),
  action(
    "deleteInvestment",
    "Delete an investment.",
    [arg("id", "String!", existingId("investment"))],
    "",
  ),
  action(
    "addInvestmentPrice",
    "Record the price of an investment at a given date.",
    [
      arg("id", "String!", newId()),
      arg("investment", "String!", existingId("investment")),
      arg("date", "Date!", date("Price date")),
      arg("price", "Float!", num("Price per unit at that date")),
    ],
    `{ id investment date price }`,
  ),
  action(
    "updateInvestmentPrice",
    "Update an investment price.",
    [
      arg("id", "String!", existingId("price")),
      arg("date", "Date", optDate("New date")),
      arg("price", "Float", optNum("New price")),
    ],
    `{ id investment date price }`,
  ),
  action(
    "deleteInvestmentPrice",
    "Delete an investment price.",
    [arg("id", "String!", existingId("price"))],
    "",
  ),

  // ── Contacts ───────────────────────────────────────────────────────────
  action(
    "createContact",
    "Add another Maille user as a contact (required before sharing accounts or activities with them).",
    [
      arg("id", "String!", newId()),
      arg("contact", "String!", str("User ID of the contact to add")),
    ],
    `{ id createdAt contact { id name email image } }`,
  ),
  action("deleteContact", "Remove a contact.", [arg("id", "String!", existingId("contact"))], ""),

  // ── Views ──────────────────────────────────────────────────────────────
  action(
    "createView",
    "Create a saved view (a stored table configuration for a resource).",
    [
      arg("id", "String!", newId()),
      arg("name", "String!", str("View name")),
      arg("scope", "String!", str("View scope, e.g. 'personal' or 'shared'")),
      arg("resource", "String!", z.enum(VIEW_RESOURCES).describe("Resource the view applies to")),
      arg(
        "config",
        "String!",
        str("View configuration as a JSON string (columns, filters, sorting)"),
      ),
    ],
    `{ id name scope resource config createdAt }`,
  ),
  action(
    "updateView",
    "Update a saved view's name and/or config.",
    [
      arg("id", "String!", existingId("view")),
      arg("name", "String", optStr("New name")),
      arg("config", "String", optStr("New config as a JSON string")),
    ],
    `{ id name scope resource config createdAt }`,
  ),
  action("deleteView", "Delete a saved view.", [arg("id", "String!", existingId("view"))], ""),

  // ── Workflows ──────────────────────────────────────────────────────────
  action(
    "triggerWorkflow",
    "Run (or re-run) the AI workflow attached to a movement: it proposes how to reconcile/categorize the movement. Creates the workflow if missing and resets failed/cancelled ones. Requires the API to be configured with an LLM key.",
    [
      arg("movementId", "String!", existingId("movement")),
      arg("message", "String", optStr("Initial user guidance recorded with the run")),
    ],
    WORKFLOW_SELECTION,
  ),
  action(
    "answerWorkflow",
    "Answer the workflow's pending question (optionally picking one of the proposed options by optionId) and resume the run. On an already-reconciled movement, the answer is handled as a read-only conversation turn.",
    [
      arg("id", "String!", existingId("workflow")),
      arg("content", "String!", str("Answer text")),
      arg(
        "optionId",
        "String",
        optStr("ID of the chosen option, if the last message proposed options"),
      ),
    ],
    WORKFLOW_SELECTION,
  ),
];

export function buildDocument(op: Operation): string {
  const variableDefs = op.args.map((a) => `$${a.name}: ${a.gqlType}`).join(", ");
  const argList = op.args.map((a) => `${a.name}: $${a.name}`).join(", ");
  const head = variableDefs ? `${op.kind} (${variableDefs})` : op.kind;
  const selection = op.selection ? ` ${op.selection}` : "";
  return `${head} { ${op.name}${argList ? `(${argList})` : ""}${selection} }`;
}

export function inputShape(op: Operation): Record<string, z.ZodTypeAny> {
  return Object.fromEntries(op.args.map((a) => [a.name, a.schema]));
}
