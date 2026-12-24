import superjson from "superjson";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/gql/client", () => ({ graphqlClient: { request: vi.fn() } }));

const persisted = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => persisted.get(key) ?? null,
  setItem: (key: string, value: string) => void persisted.set(key, value),
  removeItem: (key: string) => void persisted.delete(key),
} as unknown as Storage;

const {
  convertLegacyTransactionTemplate,
  getLegacyTransactionTemplates,
  migrateLegacyTransactionTemplate,
  migrateLegacyTransactionTemplates,
} = await import("./legacy-transaction-templates");
const { useTemplates } = await import("@/stores/transactions/templates");
type LegacyTransactionTemplate =
  import("./legacy-transaction-templates").LegacyTransactionTemplate;

const legacyTemplate = (
  id: string,
  fundMoves: LegacyTransactionTemplate["transactions"][number]["fundMoves"] = [],
): LegacyTransactionTemplate => ({
  id,
  name: `Template ${id}`,
  transactions: [
    {
      amount: 0.4,
      fromAccount: "bank",
      fromAsset: null,
      fromCounterparty: null,
      fromInvestment: null,
      fromQuantity: null,
      toAccount: "expense",
      toAsset: null,
      toCounterparty: null,
      toInvestment: null,
      toQuantity: null,
      fundMoves,
    },
  ],
});

const persistLegacy = (templates: LegacyTransactionTemplate[]) => {
  persisted.set(
    "transaction-templates",
    superjson.stringify({ version: 0, state: { templates } }),
  );
};

describe("legacy transaction template migration", () => {
  beforeEach(() => {
    persisted.clear();
    useTemplates.setState({ templates: [] });
  });

  it("converts absolute fund legs with the original base amount without changing their sign", () => {
    const template = legacyTemplate("funded", [
      {
        id: "one",
        fromFund: "fund-one",
        toFund: null,
        amount: 30,
        date: new Date("2026-01-01"),
        note: null,
        transaction: null,
      },
      {
        id: "two",
        fromFund: null,
        toFund: "fund-two",
        amount: 10,
        date: new Date("2026-01-01"),
        note: null,
        transaction: null,
      },
      {
        id: "negative",
        fromFund: "fund-three",
        toFund: null,
        amount: -5,
        date: new Date("2026-01-01"),
        note: null,
        transaction: null,
      },
    ]);

    expect(
      convertLegacyTransactionTemplate(template, 100)[0]?.fundMoves,
    ).toEqual([
      {
        id: "one",
        fromFund: "fund-one",
        toFund: null,
        amount: 0.3,
        note: null,
      },
      {
        id: "two",
        fromFund: null,
        toFund: "fund-two",
        amount: 0.1,
        note: null,
      },
    ]);
    expect(() => convertLegacyTransactionTemplate(template)).toThrow(
      "original base amount",
    );
  });

  it("retains a failed template after earlier templates were confirmed", async () => {
    const first = legacyTemplate("first");
    const second = legacyTemplate("second");
    persistLegacy([first, second]);
    const upload = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("offline"));

    const result = await migrateLegacyTransactionTemplates(upload);

    expect(upload).toHaveBeenCalledTimes(2);
    expect(result.failures).toHaveLength(1);
    expect(getLegacyTransactionTemplates().map(({ id }) => id)).toEqual([
      "second",
    ]);
    expect(persisted.has("transaction-templates-migrated")).toBe(false);

    const retry = vi.fn().mockResolvedValue(undefined);
    const retried = await migrateLegacyTransactionTemplates(retry);
    expect(retried).toEqual({ pending: 0, failures: [] });
    expect(getLegacyTransactionTemplates()).toEqual([]);
    expect(persisted.get("transaction-templates-migrated")).toBe("true");
    expect(persisted.has("transaction-templates")).toBe(false);
  });

  it("leaves fund-leg templates for explicit base-amount migration", async () => {
    const template = legacyTemplate("funded", [
      {
        id: "move",
        fromFund: "fund",
        toFund: null,
        amount: 40,
        date: new Date("2026-01-01"),
        note: null,
        transaction: null,
      },
    ]);
    persistLegacy([template]);
    const upload = vi.fn().mockResolvedValue(undefined);

    const automatic = await migrateLegacyTransactionTemplates(upload);
    expect(automatic).toEqual({ pending: 1, failures: [] });
    expect(upload).not.toHaveBeenCalled();
    expect(getLegacyTransactionTemplates()).toEqual([template]);

    await migrateLegacyTransactionTemplate(template, 100, upload);
    expect(upload).toHaveBeenCalledWith(template, 100);
    expect(getLegacyTransactionTemplates()).toEqual([]);
  });

  it("clears only legacy copies whose IDs were confirmed by the server", async () => {
    const template = legacyTemplate("confirmed", [
      {
        id: "move",
        fromFund: "fund",
        toFund: null,
        amount: 40,
        date: new Date("2026-01-01"),
        note: null,
        transaction: null,
      },
    ]);
    persistLegacy([template]);
    const upload = vi.fn().mockResolvedValue(undefined);

    const result = await migrateLegacyTransactionTemplates(
      upload,
      new Set([template.id]),
    );

    expect(result).toEqual({ pending: 0, failures: [] });
    expect(upload).not.toHaveBeenCalled();
    expect(getLegacyTransactionTemplates()).toEqual([]);
  });

  it("preserves malformed legacy storage instead of treating it as empty", async () => {
    persisted.set(
      "transaction-templates",
      superjson.stringify({ unexpected: true }),
    );

    const result = await migrateLegacyTransactionTemplates();

    expect(result.pending).toBe(1);
    expect(result.failures).toContain(
      "Legacy transaction template data is malformed",
    );
    expect(persisted.has("transaction-templates")).toBe(true);
    expect(persisted.has("transaction-templates-migrated")).toBe(false);
  });

  it("retains invalid legacy amounts instead of deleting them after a rejected write", async () => {
    const template = legacyTemplate("invalid");
    template.transactions[0]!.amount = Number.NaN;
    persistLegacy([template]);

    const result = await migrateLegacyTransactionTemplates();

    expect(result.pending).toBe(1);
    expect(result.failures[0]).toContain("invalid accounts or amounts");
    expect(getLegacyTransactionTemplates().map(({ id }) => id)).toEqual([
      "invalid",
    ]);
    expect(persisted.has("transaction-templates-migrated")).toBe(false);
  });
});
