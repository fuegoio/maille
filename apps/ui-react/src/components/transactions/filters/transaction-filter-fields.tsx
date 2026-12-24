import { flattenFundTree } from "@maille/core/funds";
import {
  type TransactionFilter,
  TransactionFilterFields,
  TransactionFilterAmountOperators,
  TransactionFilterDateOperators,
  TransactionFilterDateValues,
  TransactionFilterIsOperators,
  TransactionFilterMultipleOperators,
} from "@maille/core/views";

import type { FilterFieldDefinition } from "@/components/shared/filter-field-editor";

import { useFunds } from "@/stores/funds";

import { TransactionFilterIcons } from "./transaction-filters-icons";

export function useTransactionFilterFields(): FilterFieldDefinition<TransactionFilter>[] {
  const funds = useFunds((state) => state.funds);

  return TransactionFilterFields.map(
    (field): FilterFieldDefinition<TransactionFilter> => {
      const base = { ...field, icon: TransactionFilterIcons[field.value] };
      switch (field.value) {
        case "date":
          return {
            ...base,
            operators: TransactionFilterDateOperators,
            input: {
              type: "single",
              options: TransactionFilterDateValues.map((value) => ({
                value,
                label: value,
              })),
            },
          };
        case "amount":
          return {
            ...base,
            operators: TransactionFilterAmountOperators,
            input: { type: "number" },
          };
        case "direction":
          return {
            ...base,
            operators: TransactionFilterIsOperators,
            input: {
              type: "single",
              options: [
                { value: "in", label: "In" },
                { value: "out", label: "Out" },
              ],
            },
          };
        case "status":
          return {
            ...base,
            operators: TransactionFilterMultipleOperators,
            input: {
              type: "multiple",
              pluralLabel: "statuses",
              options: [
                { value: "scheduled", label: "Scheduled" },
                { value: "incomplete", label: "Incomplete" },
                { value: "completed", label: "Completed" },
              ],
            },
          };
        case "fund":
          return {
            ...base,
            operators: TransactionFilterMultipleOperators,
            input: {
              type: "multiple",
              pluralLabel: "funds",
              options: [
                ...flattenFundTree(funds).map(({ fund, depth }) => ({
                  value: fund.id,
                  label: fund.name,
                  marker: (
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-sm"
                      style={{
                        backgroundColor: fund.color,
                        marginLeft: depth > 0 ? `${depth * 8}px` : undefined,
                      }}
                    />
                  ),
                })),
                {
                  value: "untracked",
                  label: "Untracked",
                  marker: (
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-sm bg-muted-foreground/40"
                    />
                  ),
                },
              ],
            },
          };
      }
    },
  );
}
