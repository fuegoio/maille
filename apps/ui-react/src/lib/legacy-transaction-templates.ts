import type { Transaction } from "@maille/core/activities";
import type {
  TransactionTemplate,
  TransactionTemplateTransaction,
} from "@maille/core/transactions";

import { graphqlClient } from "@/gql/client";
import { createTransactionTemplateMutation } from "@/mutations/transactions/templates";
import { storage } from "@/stores/storage";
import { useTemplates } from "@/stores/transactions/templates";

const LEGACY_STORAGE_KEY = "transaction-templates";
const MIGRATED_STORAGE_KEY = "transaction-templates-migrated";

export type LegacyTransactionTemplate = {
  id: string;
  name: string;
  transactions: Omit<Transaction, "id">[];
};

type LegacyTemplateUploader = (
  template: LegacyTransactionTemplate,
  baseAmount?: number,
) => Promise<void>;

const readLegacyTemplates = (): LegacyTransactionTemplate[] => {
  const persisted = storage.getItem(LEGACY_STORAGE_KEY) as unknown;
  if (persisted === null) return [];
  if (typeof persisted !== "object" || Array.isArray(persisted)) {
    throw new Error("Legacy transaction template data is malformed");
  }
  const state = (persisted as { state?: unknown }).state;
  if (typeof state !== "object" || state === null || Array.isArray(state)) {
    throw new Error("Legacy transaction template data is malformed");
  }
  const templates = (state as { templates?: unknown }).templates;
  if (
    !Array.isArray(templates) ||
    templates.some(
      (template) =>
        !template ||
        typeof template !== "object" ||
        Array.isArray(template) ||
        typeof template.id !== "string" ||
        typeof template.name !== "string" ||
        !Array.isArray(template.transactions),
    )
  ) {
    throw new Error("Legacy transaction template data is malformed");
  }
  return templates as LegacyTransactionTemplate[];
};

const writeLegacyTemplates = (templates: LegacyTransactionTemplate[]) => {
  if (templates.length === 0) {
    storage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.setItem(MIGRATED_STORAGE_KEY, "true");
    return;
  }
  storage.setItem(LEGACY_STORAGE_KEY, {
    version: 0,
    state: { templates },
  });
  localStorage.removeItem(MIGRATED_STORAGE_KEY);
};

const removeLegacyTemplate = (templateId: string) => {
  writeLegacyTemplates(
    readLegacyTemplates().filter((template) => template.id !== templateId),
  );
};

export const getLegacyTransactionTemplates = () => readLegacyTemplates();

export const legacyTemplateHasFundMoves = (
  template: LegacyTransactionTemplate,
) =>
  Boolean(template) &&
  Array.isArray(template.transactions) &&
  template.transactions.some(
    (transaction) =>
      Boolean(transaction) && (transaction.fundMoves?.length ?? 0) > 0,
  );

const finiteOptionalNumber = (value: number | null | undefined) =>
  value === null || value === undefined || Number.isFinite(value);

export const convertLegacyTransactionTemplate = (
  template: LegacyTransactionTemplate,
  baseAmount?: number,
): TransactionTemplateTransaction[] => {
  if (!template || typeof template.id !== "string" || !template.id) {
    throw new Error("Legacy template has no valid ID");
  }
  if (typeof template.name !== "string" || !template.name.trim()) {
    throw new Error("Legacy template has no valid name");
  }
  if (
    !Array.isArray(template.transactions) ||
    template.transactions.length === 0
  ) {
    throw new Error("Legacy template has no transactions");
  }

  const hasFundMoves = legacyTemplateHasFundMoves(template);
  if (
    hasFundMoves &&
    (!Number.isFinite(baseAmount) || (baseAmount ?? 0) <= 0)
  ) {
    throw new Error(
      "Enter the original base amount to migrate this template's fund legs",
    );
  }

  return template.transactions.map((transaction) => {
    if (
      !transaction ||
      !Number.isFinite(transaction.amount) ||
      transaction.amount <= 0 ||
      typeof transaction.fromAccount !== "string" ||
      !transaction.fromAccount.trim() ||
      typeof transaction.toAccount !== "string" ||
      !transaction.toAccount.trim() ||
      !finiteOptionalNumber(transaction.fromQuantity) ||
      !finiteOptionalNumber(transaction.toQuantity)
    ) {
      throw new Error(
        `Legacy template “${template.name}” has a transaction with invalid accounts or amounts`,
      );
    }

    const fundMoves = (transaction.fundMoves ?? [])
      .filter(
        (move) =>
          move && move.amount > 0 && Boolean(move.fromFund || move.toFund),
      )
      .map((move) => {
        const amount =
          baseAmount === undefined ? move.amount : move.amount / baseAmount;
        if (!Number.isFinite(amount) || amount <= 0) {
          throw new Error(
            `Legacy template “${template.name}” has an invalid fund leg amount`,
          );
        }
        return {
          id: move.id || crypto.randomUUID(),
          fromFund: move.fromFund || null,
          toFund: move.toFund || null,
          amount,
          note: move.note ?? null,
        };
      });

    return {
      amount: transaction.amount,
      fromAccount: transaction.fromAccount.trim(),
      fromAsset: transaction.fromAsset ?? null,
      fromCounterparty: transaction.fromCounterparty ?? null,
      fromInvestment: transaction.fromInvestment ?? null,
      fromQuantity: transaction.fromQuantity ?? null,
      toAccount: transaction.toAccount.trim(),
      toAsset: transaction.toAsset ?? null,
      toCounterparty: transaction.toCounterparty ?? null,
      toInvestment: transaction.toInvestment ?? null,
      toQuantity: transaction.toQuantity ?? null,
      fundMoves,
    };
  });
};

const uploadLegacyTransactionTemplate: LegacyTemplateUploader = async (
  template,
  baseAmount,
) => {
  const transactions = convertLegacyTransactionTemplate(template, baseAmount);
  const name = template.name.trim();
  await graphqlClient.request(createTransactionTemplateMutation, {
    id: template.id,
    name,
    transactions,
  });

  const now = new Date().toISOString();
  const migrated: TransactionTemplate = {
    id: template.id,
    name,
    transactions,
    createdAt: now,
    updatedAt: now,
  };
  useTemplates
    .getState()
    .setTemplates([...useTemplates.getState().templates, migrated]);
};

export const migrateLegacyTransactionTemplate = async (
  template: LegacyTransactionTemplate,
  baseAmount?: number,
  upload: LegacyTemplateUploader = uploadLegacyTransactionTemplate,
) => {
  await upload(template, baseAmount);
  removeLegacyTemplate(template.id);
};

export const migrateLegacyTransactionTemplates = async (
  upload: LegacyTemplateUploader = uploadLegacyTransactionTemplate,
  confirmedTemplateIds: ReadonlySet<string> = new Set(),
): Promise<{ pending: number; failures: string[] }> => {
  if (
    localStorage.getItem(MIGRATED_STORAGE_KEY) &&
    !localStorage.getItem(LEGACY_STORAGE_KEY)
  ) {
    return { pending: 0, failures: [] };
  }

  const failures: string[] = [];
  let templates: LegacyTransactionTemplate[];
  try {
    templates = readLegacyTemplates();
  } catch (error) {
    return {
      pending: 1,
      failures: [error instanceof Error ? error.message : String(error)],
    };
  }

  for (const template of templates) {
    try {
      if (template && confirmedTemplateIds.has(template.id)) {
        removeLegacyTemplate(template.id);
        continue;
      }
      if (legacyTemplateHasFundMoves(template)) continue;
      await migrateLegacyTransactionTemplate(template, undefined, upload);
    } catch (error) {
      failures.push(
        `${template?.name || "Unnamed template"}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (templates.length === 0) writeLegacyTemplates([]);

  let pending = 0;
  try {
    pending = readLegacyTemplates().length;
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
    pending = 1;
  }
  return { pending, failures };
};
