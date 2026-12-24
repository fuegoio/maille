import type { ActivityType } from "@maille/core/activities";
import type { BudgetPeriod } from "@maille/core/budgets";

import { zodResolver } from "@hookform/resolvers/zod";
import { ActivityType as ActivityTypes } from "@maille/core/activities";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod";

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
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { getGraphQLDate } from "@/lib/date";
import { BUDGET_PERIOD_LABELS, BUDGET_TYPE_LABELS } from "@/logic/budgets";
import {
  addBudgetLevelMutation,
  createBudgetMutation,
} from "@/mutations/budgets";
import { useActivities } from "@/stores/activities";
import { useSync } from "@/stores/sync";

const createBudgetSchema = z
  .object({
    name: z.string().optional(),
    type: z.string().min(1),
    category: z.string().nullable(),
    period: z.string().min(1),
    carryoverMode: z.enum(["reset", "rolling", "forever"]),
    rollingWindow: z.number().int().min(1),
    startDate: z.date(),
    endDate: z.date().nullable(),
    amount: z.number(),
    effectiveFrom: z.date(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: "End date must be after start date",
    path: ["endDate"],
  });

type CreateBudgetFormValues = z.infer<typeof createBudgetSchema>;

interface CreateBudgetDialogProps {
  children?: ReactNode;
  onCreate?: (budgetId: string) => void;
}

export function CreateBudgetDialog({
  children,
  onCreate,
}: CreateBudgetDialogProps) {
  const mutate = useSync((state) => state.mutate);
  const categories = useActivities((state) => state.activityCategories);
  const [open, setOpen] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CreateBudgetFormValues>({
    resolver: zodResolver(createBudgetSchema),
    defaultValues: {
      name: "",
      type: ActivityTypes.EXPENSE,
      category: null,
      period: "month",
      carryoverMode: "reset",
      rollingWindow: 3,
      startDate: new Date(),
      endDate: null,
      amount: 0,
      effectiveFrom: new Date(),
    },
  });

  const carryoverMode = watch("carryoverMode");
  const startDate = watch("startDate");

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) reset();
  };

  const onSubmit = (data: CreateBudgetFormValues) => {
    const id = crypto.randomUUID();
    const carryoverWindow =
      data.carryoverMode === "reset"
        ? 1
        : data.carryoverMode === "forever"
          ? null
          : data.rollingWindow;

    mutate({
      name: "createBudget",
      mutation: createBudgetMutation,
      variables: {
        id,
        name: data.name || null,
        type: data.type,
        category: data.category,
        period: data.period,
        carryoverWindow,
        startDate: getGraphQLDate(data.startDate),
        endDate: data.endDate ? getGraphQLDate(data.endDate) : null,
      },
      rollbackData: undefined,
      events: [
        {
          type: "createBudget",
          payload: {
            id,
            name: data.name || null,
            type: data.type as ActivityType,
            category: data.category,
            period: data.period as BudgetPeriod,
            carryoverWindow,
            startDate: getGraphQLDate(data.startDate),
            endDate: data.endDate ? getGraphQLDate(data.endDate) : null,
          },
        },
      ],
    });

    const levelId = crypto.randomUUID();
    mutate({
      name: "addBudgetLevel",
      mutation: addBudgetLevelMutation,
      variables: {
        id: levelId,
        budget: id,
        amount: data.amount,
        effectiveFrom: getGraphQLDate(data.effectiveFrom),
      },
      rollbackData: { previous: null },
      events: [
        {
          type: "addBudgetLevel",
          payload: {
            id: levelId,
            budget: id,
            amount: data.amount,
            effectiveFrom: getGraphQLDate(data.effectiveFrom),
          },
        },
      ],
    });

    onCreate?.(id);
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent
        className="sm:max-w-2xl"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>New budget</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field>
            <FieldLabel>Name (optional)</FieldLabel>
            <FieldContent>
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    placeholder="Derived from the target when empty"
                  />
                )}
              />
            </FieldContent>
          </Field>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Type</FieldLabel>
              <FieldContent>
                <Controller
                  name="type"
                  control={control}
                  render={({ field }) => (
                    <NativeSelect {...field} className="w-full">
                      {Object.values(ActivityTypes).map((type) => (
                        <NativeSelectOption key={type} value={type}>
                          {BUDGET_TYPE_LABELS[type]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>Category (optional)</FieldLabel>
              <FieldContent>
                <Controller
                  name="category"
                  control={control}
                  render={({ field }) => (
                    <NativeSelect
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.value || null)}
                      className="w-full"
                    >
                      <NativeSelectOption value="">
                        Whole type
                      </NativeSelectOption>
                      {categories.map((category) => (
                        <NativeSelectOption
                          key={category.id}
                          value={category.id}
                        >
                          {category.emoji} {category.name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                />
              </FieldContent>
            </Field>
          </div>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Period</FieldLabel>
              <FieldContent>
                <Controller
                  name="period"
                  control={control}
                  render={({ field }) => (
                    <NativeSelect {...field} className="w-full">
                      {Object.entries(BUDGET_PERIOD_LABELS).map(
                        ([value, label]) => (
                          <NativeSelectOption key={value} value={value}>
                            {label}
                          </NativeSelectOption>
                        ),
                      )}
                    </NativeSelect>
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>Unspent allowance</FieldLabel>
              <FieldContent>
                <Controller
                  name="carryoverMode"
                  control={control}
                  render={({ field }) => (
                    <NativeSelect {...field} className="w-full">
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
                  )}
                />
              </FieldContent>
            </Field>

            {carryoverMode === "rolling" && (
              <Field className="w-24">
                <FieldLabel>Periods</FieldLabel>
                <FieldContent>
                  <Controller
                    name="rollingWindow"
                    control={control}
                    render={({ field }) => (
                      <Input
                        type="number"
                        min={1}
                        {...field}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                      />
                    )}
                  />
                </FieldContent>
              </Field>
            )}
          </div>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Start date</FieldLabel>
              <FieldContent>
                <Controller
                  name="startDate"
                  control={control}
                  render={({ field }) => (
                    <DatePicker
                      value={field.value}
                      onChange={(date) => {
                        field.onChange(date);
                        if (date) {
                          const effectiveFrom = watch("effectiveFrom");
                          if (!effectiveFrom) field.onChange(date);
                        }
                      }}
                      className="w-full"
                    />
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>End date (optional)</FieldLabel>
              <FieldContent>
                <Controller
                  name="endDate"
                  control={control}
                  render={({ field }) => (
                    <DatePicker
                      value={field.value ?? undefined}
                      onChange={(date) => field.onChange(date ?? null)}
                      className="w-full"
                      fromDate={startDate}
                    />
                  )}
                />
                <FieldError errors={[errors.endDate]} />
              </FieldContent>
            </Field>
          </div>

          <div className="flex gap-4">
            <Field className="flex-1">
              <FieldLabel>Amount per period</FieldLabel>
              <FieldContent>
                <Controller
                  name="amount"
                  control={control}
                  render={({ field }) => (
                    <AmountInput
                      value={field.value}
                      onChange={(value) => field.onChange(value ?? 0)}
                      mode="field"
                    />
                  )}
                />
              </FieldContent>
            </Field>

            <Field className="flex-1">
              <FieldLabel>Effective from</FieldLabel>
              <FieldContent>
                <Controller
                  name="effectiveFrom"
                  control={control}
                  render={({ field }) => (
                    <DatePicker
                      value={field.value}
                      onChange={(date) => date && field.onChange(date)}
                      className="w-full"
                    />
                  )}
                />
              </FieldContent>
            </Field>
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating..." : "Create budget"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
