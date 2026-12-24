import type { ActivityType } from "@maille/core/activities";
import type { BudgetPeriod } from "@maille/core/budgets";

import { zodResolver } from "@hookform/resolvers/zod";
import { ActivityType as ActivityTypes } from "@maille/core/activities";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod";

import { EntityIcon } from "@/components/shared/entity-icon";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getGraphQLDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { BUDGET_PERIOD_LABELS, BUDGET_TYPE_LABELS } from "@/logic/budgets";
import {
  addBudgetLevelMutation,
  createBudgetMutation,
} from "@/mutations/budgets";
import { ACTIVITY_TYPES_COLOR, useActivities } from "@/stores/activities";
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
    setValue,
    watch,
    formState: { errors, isSubmitting, dirtyFields },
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
  const watchedType = watch("type");
  const watchedCategory = watch("category");

  // The name the budget will take when the name field stays empty.
  const derivedName =
    categories.find((c) => c.id === watchedCategory)?.name ??
    BUDGET_TYPE_LABELS[watchedType as ActivityType];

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
          <DialogDescription>
            Progress derives from your activities — a budget never books into
            the ledger.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <FieldGroup>
            <Field>
              <FieldLabel>Name (optional)</FieldLabel>
              <FieldContent>
                <Controller
                  name="name"
                  control={control}
                  render={({ field }) => (
                    <Input {...field} placeholder={derivedName} />
                  )}
                />
                <FieldDescription>
                  Leave empty to name the budget after its target.
                </FieldDescription>
              </FieldContent>
            </Field>

            <FieldSet>
              <FieldLegend variant="label" className="text-muted-foreground">
                Target
              </FieldLegend>
              <div className="flex gap-4">
                <Field className="flex-1">
                  <FieldLabel>Type</FieldLabel>
                  <FieldContent>
                    <Controller
                      name="type"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.values(ActivityTypes).map((type) => (
                              <SelectItem key={type} value={type}>
                                <div
                                  className={cn(
                                    "mr-2 h-3 w-3 shrink-0 rounded-full",
                                    ACTIVITY_TYPES_COLOR[type],
                                  )}
                                />
                                <div className="text-sm font-medium">
                                  {BUDGET_TYPE_LABELS[type]}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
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
                        <Select
                          value={field.value ?? "whole-type"}
                          onValueChange={(value) =>
                            field.onChange(
                              value === "whole-type" ? null : value,
                            )
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="whole-type">
                              <div className="text-sm font-medium">
                                Whole type
                              </div>
                            </SelectItem>
                            {categories.map((category) => (
                              <SelectItem key={category.id} value={category.id}>
                                <EntityIcon
                                  value={category.emoji}
                                  color={category.color}
                                  className="mr-1"
                                />
                                <span>{category.name}</span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <FieldDescription>
                      Watch a single category or the whole type.
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </div>
            </FieldSet>

            <FieldSet>
              <FieldLegend variant="label" className="text-muted-foreground">
                Schedule
              </FieldLegend>
              <div className="flex gap-4">
                <Field className="flex-1">
                  <FieldLabel>Period</FieldLabel>
                  <FieldContent>
                    <Controller
                      name="period"
                      control={control}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(BUDGET_PERIOD_LABELS).map(
                              ([value, label]) => (
                                <SelectItem key={value} value={value}>
                                  <div className="text-sm font-medium">
                                    {label}
                                  </div>
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>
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
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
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
                      )}
                    />
                  </FieldContent>
                </Field>

                {carryoverMode === "rolling" && (
                  <Field className="w-24" data-invalid={!!errors.rollingWindow}>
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
                            onChange={(e) =>
                              field.onChange(Number(e.target.value))
                            }
                          />
                        )}
                      />
                      <FieldError errors={[errors.rollingWindow]} />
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
                            // Keep the first amount step aligned with the
                            // start date until the user picks an effective
                            // date of their own.
                            if (date && !dirtyFields.effectiveFrom) {
                              setValue("effectiveFrom", date);
                            }
                          }}
                          className="w-full"
                        />
                      )}
                    />
                  </FieldContent>
                </Field>

                <Field className="flex-1" data-invalid={!!errors.endDate}>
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
            </FieldSet>

            <FieldSet>
              <FieldLegend variant="label" className="text-muted-foreground">
                Allowance
              </FieldLegend>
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
                    <FieldDescription>
                      Granted at the start of each period.
                    </FieldDescription>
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
                    <FieldDescription>
                      When the first amount step takes effect.
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </div>
            </FieldSet>
          </FieldGroup>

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
