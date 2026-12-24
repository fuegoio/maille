import type { BudgetLevel } from "@maille/core/budgets";

import { budgetPeriodKey } from "@maille/core/budgets";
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
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { getGraphQLDate } from "@/lib/date";
import { formatPeriodStart } from "@/logic/budgets";
import {
  addBudgetLevelMutation,
  removeBudgetLevelMutation,
} from "@/mutations/budgets";
import { useSync } from "@/stores/sync";

interface BudgetLevelsProps {
  budget: BudgetDetails;
}

/**
 * The budget's effective-dated amount steps. Adding a level for a date that
 * already has one replaces it.
 */
export function BudgetLevels({ budget }: BudgetLevelsProps) {
  const mutate = useSync((state) => state.mutate);
  const currencyFormatter = useCurrencyFormatter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number>(0);
  const [effectiveFrom, setEffectiveFrom] = useState<Date>(new Date());

  const levels = [...budget.levels].sort(
    (a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime(),
  );

  const submit = () => {
    const id = crypto.randomUUID();
    const key = budgetPeriodKey(effectiveFrom);
    const previous =
      budget.levels.find((l) => budgetPeriodKey(l.effectiveFrom) === key) ??
      null;

    mutate({
      name: "addBudgetLevel",
      mutation: addBudgetLevelMutation,
      variables: {
        id: previous?.id ?? id,
        budget: budget.id,
        amount,
        effectiveFrom: getGraphQLDate(effectiveFrom),
      },
      rollbackData: { previous },
      events: [
        {
          type: "addBudgetLevel",
          payload: {
            id: previous?.id ?? id,
            budget: budget.id,
            amount,
            effectiveFrom: getGraphQLDate(effectiveFrom),
          },
        },
      ],
    });

    setOpen(false);
    setAmount(0);
    setEffectiveFrom(new Date());
  };

  const remove = (level: BudgetLevel) => {
    mutate({
      name: "removeBudgetLevel",
      mutation: removeBudgetLevelMutation,
      variables: { id: level.id },
      rollbackData: level,
      events: [{ type: "removeBudgetLevel", payload: { id: level.id } }],
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">Amount steps</h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Plus /> Add step
            </Button>
          </DialogTrigger>
          <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle>Add amount step</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <Field>
                <FieldLabel>Amount per period</FieldLabel>
                <FieldContent>
                  <AmountInput
                    value={amount}
                    onChange={(value) => setAmount(value ?? 0)}
                    mode="field"
                  />
                </FieldContent>
              </Field>
              <Field>
                <FieldLabel>Effective from</FieldLabel>
                <FieldContent>
                  <DatePicker
                    value={effectiveFrom}
                    onChange={(date) => date && setEffectiveFrom(date)}
                    className="w-full"
                  />
                </FieldContent>
              </Field>
              <p className="text-xs text-muted-foreground">
                Applies from {formatPeriodStart(effectiveFrom, budget.period)}{" "}
                onward, until a later step replaces it.
              </p>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button onClick={submit}>Add step</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {levels.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No amount steps yet — add one to set the allowance.
        </p>
      ) : (
        <div className="border-y">
          {levels.map((level) => (
            <div
              key={level.id}
              className="group flex h-10 items-center border-b px-2 last:border-b-0"
            >
              <div className="text-sm">
                {formatPeriodStart(level.effectiveFrom, budget.period)}
              </div>
              <div className="flex-1" />
              <div className="font-mono text-sm whitespace-nowrap tabular-nums">
                {currencyFormatter.format(level.amount)}
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                className="ml-2 opacity-0 group-hover:opacity-100"
                onClick={() => remove(level)}
                aria-label="Remove amount step"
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
