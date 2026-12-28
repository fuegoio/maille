import type { TransactionFilter } from "@maille/core/views";

import { Button } from "@/components/ui/button";
import { useViews } from "@/stores/views";

import { FilterTransactionsButton } from "./filter-transactions-button";
import { TransactionFilter as TransactionFilterRow } from "./transaction-filter";

interface TransactionsFiltersProps {
  /** The store-backed view to filter; ignored when filters is provided. */
  viewId?: string;
  /** Filters to edit directly (a custom view); overrides viewId. */
  filters?: TransactionFilter[];
  onFiltersChange?: (filters: TransactionFilter[]) => void;
}

export function TransactionsFilters({
  viewId,
  filters,
  onFiltersChange,
}: TransactionsFiltersProps) {
  const storeView = useViews((state) =>
    viewId === undefined ? undefined : state.getTransactionView(viewId),
  );
  const setTransactionView = useViews((state) => state.setTransactionView);

  const currentFilters = filters ?? storeView?.filters ?? [];

  const setFilters = (nextFilters: TransactionFilter[]) => {
    if (onFiltersChange !== undefined) {
      onFiltersChange(nextFilters);
    } else if (viewId !== undefined && storeView !== undefined) {
      setTransactionView(viewId, { ...storeView, filters: nextFilters });
    }
  };

  if (currentFilters.length === 0) return null;

  return (
    <header className="flex h-9 shrink-0 items-center gap-2 border-b bg-muted/50 px-2 sm:pl-11.25">
      <div className="flex flex-wrap items-center gap-2">
        {currentFilters.map((filter, index) => (
          <TransactionFilterRow
            key={index}
            modelValue={filter}
            onUpdateModelValue={(newFilter) => {
              setFilters(
                currentFilters.map((f, i) => (i === index ? newFilter : f)),
              );
            }}
            onDelete={() => {
              setFilters(currentFilters.filter((_, i) => i !== index));
            }}
          />
        ))}

        <FilterTransactionsButton
          filters={currentFilters}
          onFiltersChange={setFilters}
          variant="mini"
        />
      </div>

      <div className="mt-2 flex flex-1 items-end sm:mt-0 sm:ml-2 sm:items-center">
        <div className="hidden flex-1 sm:block" />

        <Button
          variant="ghost"
          onClick={() => setFilters([])}
          size="sm"
          className="mr-2"
        >
          Clear
        </Button>
      </div>
    </header>
  );
}
