import type { Transaction } from "@maille/core/activities";
import type {
  TransactionTemplate,
  TransactionTemplateTransaction,
} from "@maille/core/transactions";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Transaction as TransactionEditor } from "@/components/activities/transaction";
import { useTemplateMutations } from "@/components/transactions/templates/mutations";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTemplates } from "@/stores/transactions/templates";

type EditorRow = {
  key: string;
  transaction: Omit<Transaction, "id">;
};

const emptyTransaction = (amount = 0): Omit<Transaction, "id"> => ({
  amount,
  fromAccount: "",
  fromAsset: null,
  fromCounterparty: null,
  fromInvestment: null,
  fromQuantity: null,
  toAccount: "",
  toAsset: null,
  toCounterparty: null,
  toInvestment: null,
  toQuantity: null,
  fundMoves: [],
});

const editorRows = (template: TransactionTemplate | null): EditorRow[] => {
  if (!template) {
    return [{ key: crypto.randomUUID(), transaction: emptyTransaction(1) }];
  }
  return template.transactions.map((transaction) => ({
    key: crypto.randomUUID(),
    transaction: {
      ...transaction,
      fundMoves: (transaction.fundMoves ?? []).map((move) => ({
        ...move,
        date: new Date(),
        transaction: null,
      })),
    },
  }));
};

const templateTransactions = (
  rows: EditorRow[],
): TransactionTemplateTransaction[] =>
  rows.map(({ transaction }) => ({
    amount: transaction.amount,
    fromAccount: transaction.fromAccount,
    fromAsset: transaction.fromAsset ?? null,
    fromCounterparty: transaction.fromCounterparty ?? null,
    fromInvestment: transaction.fromInvestment ?? null,
    fromQuantity: transaction.fromQuantity ?? null,
    toAccount: transaction.toAccount,
    toAsset: transaction.toAsset ?? null,
    toCounterparty: transaction.toCounterparty ?? null,
    toInvestment: transaction.toInvestment ?? null,
    toQuantity: transaction.toQuantity ?? null,
    fundMoves: (transaction.fundMoves ?? []).map((move) => ({
      id: move.id,
      fromFund: move.fromFund,
      toFund: move.toFund,
      amount: move.amount,
      note: move.note,
    })),
  }));

export function TransactionTemplatesSettings() {
  const templates = useTemplates((state) => state.templates);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = templates.find((template) => template.id === selectedId);

  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl">Transaction templates</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Reusable double-entry splits. Amounts are percentages of the base
            amount entered when the template is applied.
          </p>
        </div>
        <Button size="sm" onClick={() => setSelectedId("new")}>
          <Plus />
          New template
        </Button>
      </div>

      <div className="grid min-h-64 overflow-hidden rounded-lg border md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="border-b md:border-r md:border-b-0">
          <div className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
            Saved templates
          </div>
          {templates.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No template saved yet.
            </p>
          ) : (
            <div className="flex overflow-x-auto md:block">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="min-w-40 border-b px-3 py-3 text-left text-sm last:border-b-0 hover:bg-muted/50 data-[active=true]:bg-muted/50 md:w-full md:min-w-0"
                  data-active={selectedId === template.id ? "true" : undefined}
                  onClick={() => setSelectedId(template.id)}
                >
                  <span className="block truncate font-medium">
                    {template.name}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {template.transactions.length} transaction
                    {template.transactions.length === 1 ? "" : "s"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 p-4 sm:p-6">
          {selectedId === "new" || selected ? (
            <TemplateEditor
              key={selectedId}
              template={selected ?? null}
              onSaved={setSelectedId}
              onClose={() => setSelectedId(null)}
            />
          ) : (
            <div className="flex h-full min-h-48 items-center justify-center text-center text-sm text-muted-foreground">
              Select a template to edit it, or create a new one.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function TemplateEditor({
  template,
  onSaved,
  onClose,
}: {
  template: TransactionTemplate | null;
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  const { createTemplate, updateTemplate, deleteTemplate } =
    useTemplateMutations();
  const [name, setName] = useState(template?.name ?? "");
  const [rows, setRows] = useState<EditorRow[]>(() => editorRows(template));
  const [error, setError] = useState<string | null>(null);
  const total = rows.reduce((sum, row) => sum + row.transaction.amount, 0);

  const updateRow = (
    key: string,
    update: Partial<Transaction> & {
      fundMoves?: import("@maille/core/funds").FundMove[];
    },
  ) => {
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const previous = row.transaction;
        const amount = update.amount ?? previous.amount;
        const ratio =
          update.amount !== undefined && previous.amount !== 0
            ? amount / previous.amount
            : 1;
        return {
          ...row,
          transaction: {
            ...previous,
            ...update,
            amount,
            fundMoves:
              update.fundMoves ??
              previous.fundMoves?.map((move) => ({
                ...move,
                amount: move.amount * ratio,
              })),
          },
        };
      }),
    );
  };

  const save = () => {
    if (!name.trim()) {
      setError("Template name is required.");
      return;
    }
    if (
      rows.length === 0 ||
      rows.some(
        (row) =>
          !row.transaction.fromAccount ||
          !row.transaction.toAccount ||
          row.transaction.amount <= 0,
      )
    ) {
      setError(
        "Each transaction needs two accounts and a percentage above zero.",
      );
      return;
    }

    const transactions = templateTransactions(rows);
    if (template) {
      updateTemplate(template, { name: name.trim(), transactions });
      onSaved(template.id);
    } else {
      const created = createTemplate({ name: name.trim(), transactions });
      onSaved(created.id);
    }
  };

  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel htmlFor="template-settings-name">Template name</FieldLabel>
        <Input
          id="template-settings-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Salary split"
        />
      </Field>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium">Transactions</h3>
          <span className="font-mono text-xs text-muted-foreground">
            Total {(total * 100).toFixed(2)}%
          </span>
        </div>
        {rows.map((row) => (
          <TransactionEditor
            key={row.key}
            transaction={row.transaction}
            amountMode="percentage"
            onUpdate={(update) => updateRow(row.key, update)}
            onDelete={() =>
              setRows((current) =>
                current.filter((item) => item.key !== row.key),
              )
            }
          />
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setRows((current) => [
              ...current,
              { key: crypto.randomUUID(), transaction: emptyTransaction() },
            ])
          }
        >
          <Plus />
          Add transaction
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {template && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive"
              >
                <Trash2 />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete transaction template</AlertDialogTitle>
                <AlertDialogDescription>
                  Delete “{template.name}”? Activities already created from it
                  are not changed.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    deleteTemplate(template);
                    onClose();
                  }}
                >
                  Delete template
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button type="button" onClick={save}>
          {template ? "Save changes" : "Create template"}
        </Button>
      </div>
    </div>
  );
}
