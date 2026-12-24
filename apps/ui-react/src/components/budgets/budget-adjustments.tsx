import type { BudgetAdjustment } from "@maille/core/budgets";

import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import type { BudgetDetails } from "@/stores/budgets";

import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { getGraphQLDate } from "@/lib/date";
import {
  addBudgetAdjustmentMutation,
  removeBudgetAdjustmentMutation,
} from "@/mutations/budgets";
import { useSync } from "@/stores/sync";

interface BudgetAdjustmentsProps {
  budget: BudgetDetails;
}

/** Manual balance corrections on a rolling budget, stored as deltas. */
export function BudgetAdjustments({ budget }: BudgetAdjustmentsProps) {
  const mutate = useSync((state) => state.mutate);
  const currencyFormatter = useCurrencyFormatter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<Date>(new Date());
  const [delta, setDelta] = useState<number>(0);
  const [note, setNote] = useState<string>("");

  const adjustments = [...budget.adjustments].sort(
    (a, b) => b.date.getTime() - a.date.getTime(),
  );

  const submit = () => {
    const id = crypto.randomUUID();
    mutate({
      name: "addBudgetAdjustment",
      mutation: addBudgetAdjustmentMutation,
      variables: {
        id,
        budget: budget.id,
        date: getGraphQLDate(date),
        delta,
        note: note || null,
      },
      rollbackData: undefined,
      events: [
        {
          type: "addBudgetAdjustment",
          payload: {
            id,
            budget: budget.id,
            date: getGraphQLDate(date),
            delta,
            note: note || null,
          },
        },
      ],
    });

    setOpen(false);
    setDelta(0);
    setNote("");
    setDate(new Date());
  };

  const remove = (adjustment: BudgetAdjustment) => {
    mutate({
      name: "removeBudgetAdjustment",
      mutation: removeBudgetAdjustmentMutation,
      variables: { id: adjustment.id },
      rollbackData: adjustment,
      events: [
        { type: "removeBudgetAdjustment", payload: { id: adjustment.id } },
      ],
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Balance corrections</h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus /> Add correction
            </Button>
          </DialogTrigger>
          <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle>Add balance correction</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <Field>
                <FieldLabel>Date</FieldLabel>
                <FieldContent>
                  <DatePicker
                    value={date}
                    onChange={(d) => d && setDate(d)}
                    className="w-full"
                  />
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel>Delta</FieldLabel>
                <FieldContent>
                  <AmountInput
                    value={delta}
                    onChange={(value) => setDelta(value ?? 0)}
                    mode="field"
                  />
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel>Note (optional)</FieldLabel>
                <FieldContent>
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. reset after annual bonus"
                  />
                </FieldContent>
              </Field>
              <p className="text-xs text-muted-foreground">
                Positive deltas add to the carried balance, negative ones
                subtract from it, from this date onward.
              </p>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button onClick={submit}>Add correction</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {adjustments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No corrections — the balance derives purely from allowances and
          spending.
        </p>
      ) : (
        <div className="border-y">
          {adjustments.map((adjustment) => (
            <div
              key={adjustment.id}
              className="group flex h-10 items-center border-b px-2 last:border-b-0"
            >
              <div className="text-sm">
                {format(adjustment.date, "d MMM yyyy")}
              </div>
              {adjustment.note && (
                <div className="ml-3 text-sm text-muted-foreground">
                  {adjustment.note}
                </div>
              )}
              <div className="flex-1" />
              <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                {currencyFormatter.format(adjustment.delta)}
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                className="ml-2 opacity-0 group-hover:opacity-100"
                onClick={() => remove(adjustment)}
                aria-label="Remove correction"
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
