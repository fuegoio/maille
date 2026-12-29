import { z } from "zod";
import { type McpCaller, runGraphQL } from "../graphql";

export const Id = z
  .string()
  .describe("Entity ID (UUID) or a unique prefix of at least 8 characters.");
export const NewId = z
  .uuid()
  .optional()
  .describe("Optional UUID for the new entity. Generated when omitted.");
export const IsoDate = z.iso.date().describe("Date as YYYY-MM-DD.");

export type Gql = <T>(query: string, variables?: Record<string, unknown>) => Promise<T>;

export const makeGql =
  (caller: McpCaller): Gql =>
  (query, variables) =>
    runGraphQL(caller, query, variables);

export const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});

export const inRange = (date: string, from?: string, to?: string) =>
  (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);

export const matches = (value: string | null | undefined, search?: string) =>
  !search || (value ?? "").toLowerCase().includes(search.toLowerCase());

export const page = <T>(items: T[], limit: number, offset = 0) => ({
  total: items.length,
  returned: Math.max(0, Math.min(items.length - offset, limit)),
  offset,
  items: items.slice(offset, offset + limit),
});

export const byDateDesc = (a: { date: string }, b: { date: string }) =>
  b.date.localeCompare(a.date);

export const ACCOUNT = `id name type movements default startingBalance startingCashBalance defaultFund
  sharing { sharedWith role proportion }`;
export const MOVEMENT = `id date name amount account status activities { id activity amount }`;
export const TRANSACTION = `id amount fromAccount toAccount fromAsset toAsset fromCounterparty toCounterparty fromInvestment toInvestment fromQuantity toQuantity
  fundMoves { id fromFund toFund amount note }`;
export const ACTIVITY = `id name description date status amount amounts { expense revenue investment asset neutral }
  category subcategory project types
  transactions { ${TRANSACTION} }
  movements { id movement amount }`;
export const CATEGORY = `id name emoji`;
export const SUBCATEGORY = `id name emoji category color`;
export const PROJECT = `id name emoji startDate endDate`;
export const FUND = `id name color parentFund startDate endDate`;
export const FUND_ALLOCATION = `id fund account amount`;
export const VIEW = `id name resource scope config createdAt`;
export const CONTACT = `id contact { id name email image } createdAt`;
export const COUNTERPARTY = `id name description account contact initialBalance`;
export const ASSET = `id name description location account`;
export const ASSET_VALUATION = `id asset date value`;
export const ASSET_DEPRECIATION = `id asset basis method months startMonth category subcategory expenseAccount`;
export const INVESTMENT = `id name symbol description account initialQuantity initialPrice`;
export const INVESTMENT_PRICE = `id investment date price`;
export const TRANSACTION_TEMPLATE = `id name createdAt updatedAt
  transactions { amount fromAccount toAccount fromAsset toAsset fromCounterparty toCounterparty fromInvestment toInvestment fromQuantity toQuantity
    fundMoves { id fromFund toFund amount note } }`;
