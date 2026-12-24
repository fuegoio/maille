import type { ReactNode } from "react";

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import type { BudgetDetails } from "@/stores/budgets";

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
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { getGraphQLDate } from "@/lib/date";
import { BUDGET_PERIOD_LABELS } from "@/logic/budgets";
import {
  deleteBudgetMutation,
  updateBudgetMutation,
} from "@/mutations/budgets";
import { useSync } from "@/stores/sync";

interface BudgetSettingsDialogProps {
  budget: BudgetDetails;
  children?: ReactNode;
}

export function BudgetSettingsDialog({
  budget,
  children,
}: BudgetSettingsDialogProps) {
  const mutate = useSync((state) => state.mutate);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const [name, setName] = useState(budget.name ?? "");
  const [period, setPeriod] = useState(budget.period);
  const [carryoverMode, setCarryoverMode] = useState<
    "reset" | "rolling" | "forever"
  >(
    budget.carryoverWindow === null
      ? "forever"
      : budget.carryoverWindow > 1
        ? "rolling"
        : "reset",
  );
  const [rollingWindow, setRollingWindow] = useState(
    budget.carryoverWindow && budget.carryoverWindow > 1
      ? budget.carryoverWindow
      : 3,
  );
  const [startDate, setStartDate] = useState<Date>(budget.startDate);
  const [endDate, setEndDate] = useState<Date | null>(budget.endDate);

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (value) {
      setName(budget.name ?? "");
      setPeriod(budget.period);
      setCarryoverMode(
        budget.carryoverWindow === null
          ? "forever"
          : budget.carryoverWindow > 1
            ? "rolling"
            : "reset",
      );
      setStartDate(budget.startDate);
      setEndDate(budget.endDate);
    }
  };

  const submit = () => {
    const carryoverWindow =
      carryoverMode === "reset"
        ? 1
        : carryoverMode === "forever"
          ? null
          : rollingWindow;

    mutate({
      name: "updateBudget",
      mutation: updateBudgetMutation,
      variables: {
        id: budget.id,
        name: name || null,
        period,
        carryoverWindow,
        startDate: getGraphQLDate(startDate),
        endDate: endDate ? getGraphQLDate(endDate) : null,
      },
      rollbackData: budget,
      events: [
        {
          type: "updateBudget",
          payload: {
            id: budget.id,
            name: name || null,
            period,
            carryoverWindow,
            startDate: getGraphQLDate(startDate),
            endDate: endDate ? getGraphQLDate(endDate) : null,
          },
        },
      ],
    });

    setOpen(false);
  };

  const remove = () => {
    mutate({
      name: "deleteBudget",
      mutation: deleteBudgetMutation,
      variables: { id: budget.id },
      rollbackData: budget,
      events: [{ type: "deleteBudget", payload: { id: budget.id } }],
    });

    setOpen(false);
    void navigate({ to: "/budgets" });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Budget settings</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <Field>
            <FieldLabel>Name</FieldLabel>
            <FieldContent>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Derived from the target when empty"
              />
            </FieldContent>
          </Field>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Period</FieldLabel>
              <FieldContent>
                <NativeSelect
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as typeof period)}
                  className="w-full"
                >
                  {Object.entries(BUDGET_PERIOD_LABELS).map(
                    ([value, label]) => (
                      <NativeSelectOption key={value} value={value}>
                        {label}
                      </NativeSelectOption>
                    ),
                  )}
                </NativeSelect>
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>Unspent allowance</FieldLabel>
              <FieldContent>
                <NativeSelect
                  value={carryoverMode}
                  onChange={(e) =>
                    setCarryoverMode(e.target.value as typeof carryoverMode)
                  }
                  className="w-full"
                >
                  <NativeSelectOption value="reset">
                    Resets each period
                  </NativeSelectOption>
                  <NativeSelectOption value="rolling">
                    Rolls over N periods
                  </NativeSelectOption>
                  <NativeSelectOption value="forever">
                    Rolls over indefinitely
                  </NativeSelectOption>
                </NativeSelect>
              </FieldContent>
            </Field>

            {carryoverMode === "rolling" && (
              <Field className="w-24">
                <FieldLabel>Periods</FieldLabel>
                <FieldContent>
                  <Input
                    type="number"
                    min={1}
                    value={rollingWindow}
                    onChange={(e) => setRollingWindow(Number(e.target.value))}
                  />
                </FieldContent>
              </Field>
            )}
          </div>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Start date</FieldLabel>
              <FieldContent>
                <DatePicker
                  value={startDate}
                  onChange={(date) => date && setStartDate(date)}
                  className="w-full"
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>End date (optional)</FieldLabel>
              <FieldContent>
                <DatePicker
                  value={endDate ?? undefined}
                  onChange={(date) => setEndDate(date ?? null)}
                  className="w-full"
                  fromDate={startDate}
                />
              </FieldContent>
            </Field>
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="destructive" onClick={remove}>
            Delete budget
          </Button>
          <div className="flex gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={submit}>Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
