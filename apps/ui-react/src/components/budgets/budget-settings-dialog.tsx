import type { ReactNode } from "react";

import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import type { BudgetDetails } from "@/stores/budgets";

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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
      setRollingWindow(
        budget.carryoverWindow && budget.carryoverWindow > 1
          ? budget.carryoverWindow
          : 3,
      );
      setStartDate(budget.startDate);
      setEndDate(budget.endDate);
    }
  };

  const dateError =
    endDate !== null && startDate !== null && endDate < startDate;

  const submit = () => {
    if (dateError) return;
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
      <DialogContent
        className="sm:max-w-2xl"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Budget settings</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <Field>
            <FieldLabel>Name (optional)</FieldLabel>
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
                <Select
                  value={period}
                  onValueChange={(value) => setPeriod(value as typeof period)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(BUDGET_PERIOD_LABELS).map(
                      ([value, label]) => (
                        <SelectItem key={value} value={value}>
                          <div className="text-sm font-medium">{label}</div>
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>Unspent allowance</FieldLabel>
              <FieldContent>
                <Select
                  value={carryoverMode}
                  onValueChange={(value) =>
                    setCarryoverMode(value as typeof carryoverMode)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="reset">
                      <div className="text-sm font-medium">
                        Resets each period
                      </div>
                    </SelectItem>
                    <SelectItem value="rolling">
                      <div className="text-sm font-medium">
                        Rolls over N periods
                      </div>
                    </SelectItem>
                    <SelectItem value="forever">
                      <div className="text-sm font-medium">
                        Rolls over indefinitely
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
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
                {dateError && (
                  <p className="text-xs text-destructive">
                    End date must be after start date
                  </p>
                )}
              </FieldContent>
            </Field>
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive">
                Delete budget
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete budget</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete this budget? Its amount steps,
                  overrides and corrections go with it. This action cannot be
                  undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={remove} variant="destructive">
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <div className="flex gap-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={submit} disabled={dateError}>
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
