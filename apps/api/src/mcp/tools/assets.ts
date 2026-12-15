import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  ASSET,
  ASSET_DEPRECIATION,
  ASSET_VALUATION,
  type Gql,
  Id,
  INVESTMENT,
  INVESTMENT_PRICE,
  IsoDate,
  NewId,
  text,
} from "./shared";

export function registerAssetsReadTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "list_assets_and_investments",
    {
      title: "List assets and investments",
      description:
        "Lists assets with their valuations and depreciation schedules, and investments with their price history.",
      annotations: { readOnlyHint: true },
    },
    async () =>
      text(
        await gql(`{
          assets { ${ASSET} }
          assetValuations { ${ASSET_VALUATION} }
          assetDepreciations { ${ASSET_DEPRECIATION} }
          investments { ${INVESTMENT} }
          investmentPrices { ${INVESTMENT_PRICE} }
        }`),
      ),
  );
}

export function registerAssetsWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "create_asset",
    {
      title: "Create an asset",
      description: "Records an asset (e.g. a house, a car) held on an account.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        account: Id.describe("Account holding the asset."),
        description: z.string().optional(),
        location: z.string().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createAsset } = await gql<{ createAsset: unknown }>(
        `mutation CreateAsset($id: String!, $name: String!, $account: String!, $description: String, $location: String) {
          createAsset(id: $id, name: $name, account: $account, description: $description, location: $location) { ${ASSET} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createAsset);
    },
  );

  server.registerTool(
    "update_asset",
    {
      title: "Update an asset",
      description: "Updates an asset's name, description, location or account.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        account: Id.optional(),
        description: z.string().optional(),
        location: z.string().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateAsset } = await gql<{ updateAsset: unknown }>(
        `mutation UpdateAsset($id: String!, $name: String, $account: String, $description: String, $location: String) {
          updateAsset(id: $id, name: $name, account: $account, description: $description, location: $location) { ${ASSET} }
        }`,
        args,
      );
      return text(updateAsset);
    },
  );

  server.registerTool(
    "delete_asset",
    {
      title: "Delete an asset",
      description: "Deletes an asset.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteAsset } = await gql<{ deleteAsset: unknown }>(
        `mutation DeleteAsset($id: String!) { deleteAsset(id: $id) { id success } }`,
        { id },
      );
      return text(deleteAsset);
    },
  );

  server.registerTool(
    "add_asset_valuation",
    {
      title: "Add an asset valuation",
      description: "Records the value of an asset at a date.",
      inputSchema: z.object({
        id: NewId,
        asset: Id,
        date: IsoDate,
        value: z.number(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { addAssetValuation } = await gql<{ addAssetValuation: unknown }>(
        `mutation AddValuation($id: String!, $asset: String!, $date: Date!, $value: Float!) {
          addAssetValuation(id: $id, asset: $asset, date: $date, value: $value) { ${ASSET_VALUATION} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(addAssetValuation);
    },
  );

  server.registerTool(
    "update_asset_valuation",
    {
      title: "Update an asset valuation",
      description: "Updates an asset valuation's value or date.",
      inputSchema: z.object({
        id: Id,
        value: z.number().optional(),
        date: IsoDate.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateAssetValuation } = await gql<{ updateAssetValuation: unknown }>(
        `mutation UpdateValuation($id: String!, $value: Float, $date: Date) {
          updateAssetValuation(id: $id, value: $value, date: $date) { ${ASSET_VALUATION} }
        }`,
        args,
      );
      return text(updateAssetValuation);
    },
  );

  server.registerTool(
    "delete_asset_valuation",
    {
      title: "Delete an asset valuation",
      description: "Deletes an asset valuation.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteAssetValuation } = await gql<{ deleteAssetValuation: unknown }>(
        `mutation DeleteValuation($id: String!) { deleteAssetValuation(id: $id) }`,
        { id },
      );
      return text(deleteAssetValuation);
    },
  );

  server.registerTool(
    "create_asset_depreciation",
    {
      title: "Create an asset depreciation schedule",
      description:
        "Schedules the depreciation of an asset over `months` from `startMonth`, posting to an expense account.",
      inputSchema: z.object({
        id: NewId,
        asset: Id,
        basis: z.number().describe("Depreciable basis amount."),
        method: z.string().min(1).describe("Depreciation method (e.g. linear)."),
        months: z.number().int().positive(),
        startMonth: IsoDate,
        expenseAccount: Id,
        category: Id.optional(),
        subcategory: Id.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createAssetDepreciation } = await gql<{ createAssetDepreciation: unknown }>(
        `mutation CreateDepreciation($id: String!, $asset: String!, $basis: Float!, $method: String!,
          $months: Int!, $startMonth: Date!, $expenseAccount: String!, $category: String, $subcategory: String) {
          createAssetDepreciation(id: $id, asset: $asset, basis: $basis, method: $method, months: $months,
            startMonth: $startMonth, expenseAccount: $expenseAccount, category: $category, subcategory: $subcategory) { ${ASSET_DEPRECIATION} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createAssetDepreciation);
    },
  );

  server.registerTool(
    "update_asset_depreciation",
    {
      title: "Update an asset depreciation schedule",
      description:
        "Updates a depreciation schedule's basis, months, start month, accounts or category.",
      inputSchema: z.object({
        id: Id,
        basis: z.number().optional(),
        method: z.string().min(1).optional(),
        months: z.number().int().positive().optional(),
        startMonth: IsoDate.optional(),
        expenseAccount: Id.optional(),
        category: Id.optional(),
        subcategory: Id.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateAssetDepreciation } = await gql<{ updateAssetDepreciation: unknown }>(
        `mutation UpdateDepreciation($id: String!, $basis: Float, $method: String, $months: Int,
          $startMonth: Date, $expenseAccount: String, $category: String, $subcategory: String) {
          updateAssetDepreciation(id: $id, basis: $basis, method: $method, months: $months,
            startMonth: $startMonth, expenseAccount: $expenseAccount, category: $category, subcategory: $subcategory) { ${ASSET_DEPRECIATION} }
        }`,
        args,
      );
      return text(updateAssetDepreciation);
    },
  );

  server.registerTool(
    "delete_asset_depreciation",
    {
      title: "Delete an asset depreciation schedule",
      description: "Deletes a depreciation schedule.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteAssetDepreciation } = await gql<{ deleteAssetDepreciation: unknown }>(
        `mutation DeleteDepreciation($id: String!) { deleteAssetDepreciation(id: $id) { id success } }`,
        { id },
      );
      return text(deleteAssetDepreciation);
    },
  );

  server.registerTool(
    "create_investment",
    {
      title: "Create an investment",
      description: "Records an investment (e.g. a stock) held on an account.",
      inputSchema: z.object({
        id: NewId,
        name: z.string().min(1),
        account: Id.describe("Investment account holding it."),
        symbol: z.string().optional(),
        description: z.string().optional(),
        initialQuantity: z.number().optional(),
        initialPrice: z.number().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { createInvestment } = await gql<{ createInvestment: unknown }>(
        `mutation CreateInvestment($id: String!, $name: String!, $account: String!, $symbol: String,
          $description: String, $initialQuantity: Float, $initialPrice: Float) {
          createInvestment(id: $id, name: $name, account: $account, symbol: $symbol,
            description: $description, initialQuantity: $initialQuantity, initialPrice: $initialPrice) { ${INVESTMENT} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(createInvestment);
    },
  );

  server.registerTool(
    "update_investment",
    {
      title: "Update an investment",
      description: "Updates an investment's name, symbol, description, account or initial values.",
      inputSchema: z.object({
        id: Id,
        name: z.string().min(1).optional(),
        account: Id.optional(),
        symbol: z.string().optional(),
        description: z.string().optional(),
        initialQuantity: z.number().optional(),
        initialPrice: z.number().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateInvestment } = await gql<{ updateInvestment: unknown }>(
        `mutation UpdateInvestment($id: String!, $name: String, $account: String, $symbol: String,
          $description: String, $initialQuantity: Float, $initialPrice: Float) {
          updateInvestment(id: $id, name: $name, account: $account, symbol: $symbol,
            description: $description, initialQuantity: $initialQuantity, initialPrice: $initialPrice) { ${INVESTMENT} }
        }`,
        args,
      );
      return text(updateInvestment);
    },
  );

  server.registerTool(
    "delete_investment",
    {
      title: "Delete an investment",
      description: "Deletes an investment.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteInvestment } = await gql<{ deleteInvestment: unknown }>(
        `mutation DeleteInvestment($id: String!) { deleteInvestment(id: $id) }`,
        { id },
      );
      return text(deleteInvestment);
    },
  );

  server.registerTool(
    "add_investment_price",
    {
      title: "Add an investment price",
      description: "Records the price of an investment at a date.",
      inputSchema: z.object({
        id: NewId,
        investment: Id,
        date: IsoDate,
        price: z.number(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { addInvestmentPrice } = await gql<{ addInvestmentPrice: unknown }>(
        `mutation AddPrice($id: String!, $investment: String!, $date: Date!, $price: Float!) {
          addInvestmentPrice(id: $id, investment: $investment, date: $date, price: $price) { ${INVESTMENT_PRICE} }
        }`,
        { ...args, id: args.id ?? crypto.randomUUID() },
      );
      return text(addInvestmentPrice);
    },
  );

  server.registerTool(
    "update_investment_price",
    {
      title: "Update an investment price",
      description: "Updates an investment price's price or date.",
      inputSchema: z.object({
        id: Id,
        price: z.number().optional(),
        date: IsoDate.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async (args) => {
      const { updateInvestmentPrice } = await gql<{ updateInvestmentPrice: unknown }>(
        `mutation UpdatePrice($id: String!, $price: Float, $date: Date) {
          updateInvestmentPrice(id: $id, price: $price, date: $date) { ${INVESTMENT_PRICE} }
        }`,
        args,
      );
      return text(updateInvestmentPrice);
    },
  );

  server.registerTool(
    "delete_investment_price",
    {
      title: "Delete an investment price",
      description: "Deletes an investment price.",
      inputSchema: z.object({ id: Id }),
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const { deleteInvestmentPrice } = await gql<{ deleteInvestmentPrice: unknown }>(
        `mutation DeletePrice($id: String!) { deleteInvestmentPrice(id: $id) }`,
        { id },
      );
      return text(deleteInvestmentPrice);
    },
  );
}
