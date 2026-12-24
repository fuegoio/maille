import type { Transaction } from "@maille/core/activities";
import type { FundMove } from "@maille/core/funds";
import type { Movement } from "@maille/core/movements";

import { zodResolver } from "@hookform/resolvers/zod";
import { AccountType, type Account } from "@maille/core/accounts";
import { extractDateFromMovementName } from "@maille/core/movements";
import {
  scaleTransactionTemplateTransactions,
  type TransactionTemplate,
} from "@maille/core/transactions";
import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import z from "zod";

import { useContextNavigate } from "@/components/navigation/breadcrumbs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MotionItem, MotionList } from "@/components/ui/motion-list";
import { RollingAmount } from "@/components/ui/rolling-amount";
import { Textarea } from "@/components/ui/textarea";
import { useAccountDefaultFunds } from "@/hooks/use-account-default-funds";
import { getGraphQLDate } from "@/lib/date";
import {
  activityCreateHistoryEvent,
  linkMovementHistoryEvent,
} from "@/lib/history-events";
import { classifyFundMoves } from "@/logic/funds";
import { createActivityMutation } from "@/mutations/activities";
import { useAccounts } from "@/stores/accounts";
import { useActivities } from "@/stores/activities";
import { useSync } from "@/stores/sync";

import { ProjectSelect } from "../projects/project-select";
import { DatePicker } from "../ui/date-picker";
import { ActivityCategorySelect } from "./activity-category-select";
import { ActivitySubcategorySelect } from "./activity-subcategory-select";
import { Transaction as TransactionComponent } from "./transaction";
import { TransactionDropdown } from "./transaction-dropdown";

// Form schema using zod
const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  date: z.date(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  project: z.string().optional(),
  transactions: z.array(
    z.object({
      fromAccount: z.string().min(1, "From account is required"),
      fromAsset: z.string().nullable(),
      fromCounterparty: z.string().nullable(),
      fromInvestment: z.string().nullable(),
      fromQuantity: z.number().nullable(),
      toAccount: z.string().min(1, "To account is required"),
      toAsset: z.string().nullable(),
      toCounterparty: z.string().nullable(),
      toInvestment: z.string().nullable(),
      toQuantity: z.number().nullable(),
      amount: z.number().min(0.01, "Amount must be greater than 0"),
      fundMoves: z.array(
        z.object({
          id: z.string(),
          fromFund: z.string().nullable(),
          toFund: z.string().nullable(),
          amount: z.number(),
          date: z.date(),
          note: z.string().nullable(),
          transaction: z.string().nullable(),
        }),
      ),
    }),
  ),
});

type FormValues = z.infer<typeof formSchema>;

interface AddActivityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  movement?: Movement;
  movements?: Movement[];
  amount?: number;
  name?: string;
  date?: Date;
  category?: string;
  subcategory?: string;
  project?: string;
}

export function AddActivityModal({
  open,
  onOpenChange,
  movement,
  movements,
  amount,
  name,
  date,
  category,
  subcategory,
  project,
}: AddActivityModalProps) {
  // The form is keyed on its seeding inputs: changing them remounts it with
  // fresh defaults, while store refreshes re-render without touching it.
  const seedKey = [
    movement?.id ?? null,
    movements ? movements.map((m) => m.id).join(",") : null,
    name ?? null,
    date?.getTime() ?? null,
    amount ?? null,
    category ?? null,
    subcategory ?? null,
    project ?? null,
  ].join("|");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <AddActivityForm
          key={seedKey}
          onOpenChange={onOpenChange}
          movement={movement}
          movements={movements}
          initialAmount={amount}
          initialName={name}
          initialDate={date}
          initialCategory={category}
          initialSubcategory={subcategory}
          initialProject={project}
        />
      </DialogContent>
    </Dialog>
  );
}

// Guess best transaction accounts: money out goes bank -> expense,
// money in goes revenue -> bank (the movement's account takes one leg).
function guessBestTransaction({
  movement,
  movements,
  accounts,
}: {
  movement?: Movement;
  movements?: Movement[];
  accounts: Account[];
}) {
  const movementAmount = movement
    ? movement.amount
    : movements && movements.length > 0
      ? movements[0].amount
      : undefined;
  const isRevenue = movementAmount !== undefined ? movementAmount > 0 : false;

  let fromAccount: string | undefined;
  let toAccount: string | undefined;

  if (!isRevenue) {
    fromAccount = accounts.find((a) => a.type === AccountType.BANK_ACCOUNT)?.id;
    toAccount = accounts.find((a) => a.type === AccountType.EXPENSE)?.id;

    if (movement) {
      fromAccount = movement.account;
    } else if (movements) {
      const firstMovement = movements[0];
      if (movements.every((m) => m.account === firstMovement.account)) {
        fromAccount = firstMovement.account;
      }
    }
  } else {
    fromAccount = accounts.find((a) => a.type === AccountType.REVENUE)?.id;
    toAccount = accounts.find((a) => a.type === AccountType.BANK_ACCOUNT)?.id;

    if (movement) {
      toAccount = movement.account;
    } else if (movements) {
      const firstMovement = movements[0];
      if (movements.every((m) => m.account === firstMovement.account)) {
        toAccount = firstMovement.account;
      }
    }
  }

  return { fromAccount, toAccount };
}

interface AddActivityFormProps {
  onOpenChange: (open: boolean) => void;
  movement?: Movement;
  movements?: Movement[];
  initialAmount?: number;
  initialName?: string;
  initialDate?: Date;
  initialCategory?: string;
  initialSubcategory?: string;
  initialProject?: string;
}

// Mounted inside DialogContent, so it only exists while the dialog is open
// and starts from fresh defaults on every open.
function AddActivityForm({
  onOpenChange,
  movement,
  movements,
  initialAmount,
  initialName,
  initialDate,
  initialCategory,
  initialSubcategory,
  initialProject,
}: AddActivityFormProps) {
  const categories = useActivities((state) => state.activityCategories);
  const subcategories = useActivities((state) => state.activitySubcategories);
  const accounts = useAccounts((state) => state.accounts);
  const defaultFundByAccount = useAccountDefaultFunds();
  const mutate = useSync((state) => state.mutate);
  const contextNavigate = useContextNavigate();
  const [appliedTemplate, setAppliedTemplate] = React.useState<{
    id: string;
    amount: number;
  } | null>(null);

  const bestTransaction = guessBestTransaction({
    movement,
    movements,
    accounts,
  });

  const getMovementDate = (m: Movement | undefined): Date => {
    if (!m) return initialDate || new Date();
    const extractedDate = extractDateFromMovementName(m.name, m.date);
    return extractedDate || m.date;
  };
  const initialFormDate = movement
    ? getMovementDate(movement)
    : initialDate || new Date();

  const initialTransactions = [];
  if (bestTransaction) {
    const amount = movement ? Math.abs(movement.amount) : (initialAmount ?? 0);
    initialTransactions.push({
      fromAccount: bestTransaction.fromAccount,
      fromAsset: null,
      fromCounterparty: null,
      fromInvestment: null,
      fromQuantity: null,
      toAccount: bestTransaction.toAccount,
      toAsset: null,
      toCounterparty: null,
      toInvestment: null,
      toQuantity: null,
      amount,
      // Each side lands in its account's default fund, so the activity
      // is classified from the start
      fundMoves: classifyFundMoves({
        fromAccount: bestTransaction.fromAccount ?? "",
        toAccount: bestTransaction.toAccount ?? "",
        amount: amount ?? 0,
        accounts,
        defaultFundByAccount,
        date: initialFormDate,
      }),
    });
  }

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: movement ? movement.name : initialName || "",
      description: "",
      date: initialFormDate,
      category: initialCategory,
      subcategory: initialSubcategory,
      project: initialProject,
      transactions: initialTransactions,
    },
  });

  const { control, handleSubmit, watch, setValue, formState } = form;
  const { errors } = formState;

  const nameInputRef = React.useRef<HTMLInputElement>(null);

  // Watch form values
  const category = watch("category");
  const date = watch("date");
  const transactions = watch("transactions");

  // Stable row keys: the form's transactions carry no ids, so one key per
  // row lives in a ref. The add / delete handlers keep it aligned, so a
  // deleted row exits with its own content; the length guard covers resets.
  const rowKeysRef = React.useRef<string[]>([]);
  while (rowKeysRef.current.length < transactions.length) {
    rowKeysRef.current.push(crypto.randomUUID());
  }
  rowKeysRef.current.length = transactions.length;
  const rowKeys = rowKeysRef.current;

  // Calculate transactions sum
  const transactionsSum = transactions.reduce((sum, t) => sum + t.amount, 0);

  // Handle transaction updates for the form
  const handleTransactionUpdate = (
    transactionIndex: number,
    updateData: Partial<Transaction> & { fundMoves?: FundMove[] },
  ) => {
    setAppliedTemplate(null);
    const updatedTransactions = [...transactions];
    const current = updatedTransactions[transactionIndex];
    const newAmount = updateData.amount ?? current.amount;
    const accountChanged =
      updateData.fromAccount !== undefined ||
      updateData.toAccount !== undefined;
    const newFundMoves =
      updateData.fundMoves ??
      // An account change re-pins each side to its account's default fund:
      // a row that started untracked picks the new account's fund, and a
      // row leaving a funded account drops back to untracked
      (accountChanged
        ? classifyFundMoves({
            fromAccount: updateData.fromAccount ?? current.fromAccount,
            toAccount: updateData.toAccount ?? current.toAccount,
            amount: newAmount,
            accounts,
            defaultFundByAccount,
            date: date ?? new Date(),
          })
        : current.fundMoves?.map((move) => ({
            ...move,
            amount: newAmount,
          })));
    updatedTransactions[transactionIndex] = {
      ...current,
      ...updateData,
      fundMoves: newFundMoves,
    };
    setValue("transactions", updatedTransactions);
  };

  // Handle transaction deletion for the form
  const handleTransactionDelete = (transactionIndex: number) => {
    setAppliedTemplate(null);
    rowKeysRef.current.splice(transactionIndex, 1);
    const updatedTransactions = [...transactions];
    updatedTransactions.splice(transactionIndex, 1);
    setValue("transactions", updatedTransactions);
  };

  // Add a new transaction
  const addTransaction = React.useCallback(() => {
    setAppliedTemplate(null);
    rowKeysRef.current.push(crypto.randomUUID());
    const { fromAccount, toAccount } = guessBestTransaction({
      movement,
      movements,
      accounts,
    });
    let amount = 0;

    if (movement) {
      amount = Math.abs(movement.amount);
    } else if (movements && movements.length > 0) {
      const firstMovement = movements[0];
      amount = Math.abs(firstMovement.amount);
    }

    setValue("transactions", [
      ...transactions,
      {
        fromAccount: fromAccount || "",
        fromAsset: null,
        fromCounterparty: null,
        fromInvestment: null,
        fromQuantity: null,
        toAccount: toAccount || "",
        toAsset: null,
        toCounterparty: null,
        toInvestment: null,
        toQuantity: null,
        amount,
        // Each side lands in its account's default fund, so the activity
        // is classified from the start
        fundMoves: classifyFundMoves({
          fromAccount: fromAccount || "",
          toAccount: toAccount || "",
          amount,
          accounts,
          defaultFundByAccount,
          date: date ?? new Date(),
        }),
      },
    ]);
  }, [
    movement,
    movements,
    transactions,
    setValue,
    accounts,
    defaultFundByAccount,
    date,
  ]);

  // Handle form submission
  const onSubmit = (data: FormValues) => {
    if (movements) {
      // Handle multiple movements
      createMultipleActivities(data);
    } else {
      // Handle single activity
      createActivity(data);
    }
  };

  // Create a single activity
  const createActivity = (data: FormValues) => {
    const transactionsWithIds = data.transactions.map((t) => ({
      ...t,
      id: crypto.randomUUID(),
    }));

    const newActivity = {
      id: crypto.randomUUID(),
      name: data.name,
      description: data.description || null,
      date: getGraphQLDate(data.date),
      category: data.category || null,
      subcategory: data.subcategory || null,
      project: data.project || null,
      transactions: transactionsWithIds.map((t) => ({
        id: t.id,
        fromAccount: t.fromAccount,
        fromAsset: t.fromAsset || null,
        fromCounterparty: t.fromCounterparty || null,
        fromInvestment: t.fromInvestment || null,
        fromQuantity: t.fromQuantity ?? null,
        toAccount: t.toAccount,
        toAsset: t.toAsset || null,
        toCounterparty: t.toCounterparty || null,
        toInvestment: t.toInvestment || null,
        toQuantity: t.toQuantity ?? null,
        amount: t.amount,
      })),
      movement: movement
        ? {
            id: crypto.randomUUID(),
            movement: movement.id,
            amount: movement.amount,
          }
        : undefined,
    };

    const eventPayload = {
      ...newActivity,
      transactions: newActivity.transactions.map((t) => {
        const source = transactionsWithIds.find((s) => s.id === t.id);
        return {
          ...t,
          fundMoves: (source?.fundMoves ?? []).map((move) => ({
            id: move.id,
            fromFund: move.fromFund,
            toFund: move.toFund,
            amount: move.amount,
            // Fund moves date with their activity, never the staging moment
            date: newActivity.date,
            note: move.note,
            transaction: t.id,
          })),
        };
      }),
    };

    const transactionVariables = newActivity.transactions.map((t) => {
      const source = transactionsWithIds.find((s) => s.id === t.id);
      return {
        ...t,
        fundMoves: (source?.fundMoves ?? []).map((move) => ({
          id: move.id,
          fromFund: move.fromFund,
          toFund: move.toFund,
          amount: move.amount,
          note: move.note,
        })),
      };
    });
    const variables = {
      ...newActivity,
      transactions: appliedTemplate ? undefined : transactionVariables,
      templateId: appliedTemplate?.id,
      amount: appliedTemplate?.amount,
    };

    mutate({
      name: "createActivity",
      mutation: createActivityMutation,
      variables,
      rollbackData: undefined,
      events: [
        {
          type: "createActivity",
          payload: eventPayload,
        },
        activityCreateHistoryEvent(newActivity.id),
        ...(movement
          ? [
              linkMovementHistoryEvent(
                movement,
                { id: newActivity.id, name: data.name },
                movement.amount,
              ),
            ]
          : []),
      ],
    });

    onOpenChange(false);
    void contextNavigate({
      to: "/activities/$id",
      params: { id: newActivity.id },
    });
  };

  // Create multiple activities from movements
  const createMultipleActivities = (data: FormValues) => {
    if (!movements) return;

    movements.forEach((movement) => {
      const { fromAccount, toAccount } = guessBestTransaction({
        movement,
        movements,
        accounts,
      });

      const extractedDate = extractDateFromMovementName(
        movement.name,
        movement.date,
      );
      const activityDate = extractedDate || movement.date;

      const transactionId = crypto.randomUUID();
      // Each side lands in its account's default fund, so the activity
      // is classified from the start
      const fundMoves = classifyFundMoves({
        fromAccount: fromAccount ?? "",
        toAccount: toAccount ?? "",
        amount: Math.abs(movement.amount),
        accounts,
        defaultFundByAccount,
        date: activityDate,
      });

      const newActivity = {
        id: crypto.randomUUID(),
        name: movement.name,
        description: data.description || null,
        date: getGraphQLDate(activityDate),
        category: data.category || null,
        subcategory: data.subcategory || null,
        project: data.project || null,
        transactions: [
          {
            id: transactionId,
            fromAccount: fromAccount!,
            toAccount: toAccount!,
            amount: Math.abs(movement.amount),
            fundMoves: fundMoves.map((move) => ({
              id: move.id,
              fromFund: move.fromFund,
              toFund: move.toFund,
              amount: move.amount,
              note: move.note,
            })),
          },
        ],
        movements: [
          {
            id: crypto.randomUUID(),
            movement: movement.id,
            amount: movement.amount,
          },
        ],
      };

      const eventPayload = {
        ...newActivity,
        transactions: newActivity.transactions.map((t) => ({
          ...t,
          fundMoves: fundMoves.map((move) => ({
            id: move.id,
            fromFund: move.fromFund,
            toFund: move.toFund,
            amount: move.amount,
            // Fund moves date with their activity, never the staging moment
            date: newActivity.date,
            note: move.note,
            transaction: t.id,
          })),
        })),
      };

      mutate({
        name: "createActivity",
        mutation: createActivityMutation,
        variables: {
          ...newActivity,
        },
        rollbackData: undefined,
        events: [
          {
            type: "createActivity",
            payload: eventPayload,
          },
          activityCreateHistoryEvent(newActivity.id),
        ],
      });
    });

    onOpenChange(false);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {movement && (
            <div>
              {accounts.find((a) => a.id === movement.account)?.name ||
                movement.account}{" "}
              - {movement.name}
            </div>
          )}
          {movements && <div>{movements.length} movements</div>}
          {!movement && !movements && <div>New activity</div>}
        </DialogTitle>
      </DialogHeader>

      {/* Main content */}
      <form onSubmit={handleSubmit(onSubmit)} className="min-w-0">
        {/* Date picker */}
        {!movements && (
          <Controller
            name="date"
            control={control}
            render={({ field, fieldState }) => (
              <>
                <label htmlFor="date" className="sr-only">
                  Date
                </label>
                <DatePicker
                  id="date"
                  showIcon={false}
                  value={field.value}
                  onChange={field.onChange}
                  className="h-auto border-0 bg-transparent px-0 py-0.5 font-normal text-muted-foreground hover:bg-transparent focus-visible:ring-0 focus-visible:ring-transparent dark:bg-transparent dark:hover:bg-transparent"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </>
            )}
          />
        )}
        {movements && (
          <div className="py-0.5 text-sm text-muted-foreground">
            Date of the movement
          </div>
        )}

        {/* Name input */}
        <Controller
          name="name"
          control={control}
          render={({ field }) => (
            <>
              <Input
                {...field}
                ref={nameInputRef}
                id="name"
                aria-label="Activity name"
                placeholder="Activity name"
                autoFocus
                className="mt-1 h-auto w-full border-0 bg-transparent px-0 py-0.5 text-2xl font-semibold focus-visible:ring-0 focus-visible:ring-transparent md:text-2xl dark:bg-transparent"
              />
              {errors.name && <FieldError errors={[errors.name]} />}
            </>
          )}
        />

        {/* Description */}
        <Controller
          name="description"
          control={control}
          render={({ field }) => (
            <Textarea
              {...field}
              id="description"
              aria-label="Description"
              className="mt-2 min-h-0 w-full resize-none border-0 bg-transparent px-0 py-0.5 text-sm focus-visible:ring-0 focus-visible:ring-transparent dark:bg-transparent"
              placeholder="Add a description ..."
              rows={1}
            />
          )}
        />

        {/* Category, Subcategory, Project selectors */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Controller
            name="category"
            control={control}
            render={({ field }) => (
              <ActivityCategorySelect
                value={field.value || null}
                onValueChange={(value) => {
                  field.onChange(value ?? "");
                  setValue("subcategory", "");
                }}
                categories={categories}
                disabled={categories.length === 0}
                placeholder="Category"
              />
            )}
          />

          <Controller
            name="subcategory"
            control={control}
            render={({ field }) => (
              <ActivitySubcategorySelect
                value={field.value || null}
                onValueChange={(val) => field.onChange(val ?? "")}
                categoryId={category}
                subcategories={subcategories}
              />
            )}
          />

          {/* Project Select */}
          <Controller
            name="project"
            control={control}
            render={({ field }) => (
              <ProjectSelect
                value={field.value || null}
                onValueChange={(value) => field.onChange(value ?? "")}
              />
            )}
          />
        </div>

        {/* Transactions section */}
        <div className="mt-4 border-t pt-4">
          <div className="mb-2 flex items-center justify-between pr-2">
            <h3 className="text-sm font-medium">Transactions</h3>
            <div className="flex items-center gap-2">
              <span className="mr-2 font-mono text-sm text-muted-foreground">
                <RollingAmount value={transactionsSum} />
              </span>
              {!movements && (
                <TransactionDropdown
                  transactions={transactions}
                  baseAmount={
                    movement ? Math.abs(movement.amount) : transactionsSum
                  }
                  onApplyTemplate={(
                    template: TransactionTemplate,
                    baseAmount: number,
                  ) => {
                    const newTransactions =
                      scaleTransactionTemplateTransactions(
                        template.transactions,
                        baseAmount,
                      );
                    setAppliedTemplate({ id: template.id, amount: baseAmount });
                    rowKeysRef.current = newTransactions.map(() =>
                      crypto.randomUUID(),
                    );
                    setValue(
                      "transactions",
                      newTransactions.map((transaction) => ({
                        fromAccount: transaction.fromAccount,
                        fromAsset: transaction.fromAsset || null,
                        fromCounterparty: transaction.fromCounterparty || null,
                        fromInvestment: transaction.fromInvestment || null,
                        fromQuantity: transaction.fromQuantity ?? null,
                        toAccount: transaction.toAccount,
                        toAsset: transaction.toAsset || null,
                        toCounterparty: transaction.toCounterparty || null,
                        toInvestment: transaction.toInvestment || null,
                        toQuantity: transaction.toQuantity ?? null,
                        amount: transaction.amount,
                        fundMoves: (transaction.fundMoves ?? []).map(
                          (move) => ({
                            ...move,
                            date: date ?? new Date(),
                            transaction: null,
                          }),
                        ),
                      })),
                    );
                  }}
                  onAddTransaction={() => addTransaction()}
                />
              )}
            </div>
          </div>

          <div className="space-y-3 pr-1">
            <MotionList>
              {transactions.map((transaction, index) => (
                <MotionItem key={rowKeys[index] ?? index}>
                  <TransactionComponent
                    transaction={transaction}
                    showMetadata={false}
                    className={
                      index !== transactions.length - 1 ? "border-b" : ""
                    }
                    onUpdate={(updateData) =>
                      handleTransactionUpdate(index, updateData)
                    }
                    onDelete={() => handleTransactionDelete(index)}
                  />
                </MotionItem>
              ))}
            </MotionList>
          </div>
        </div>

        <DialogFooter className="mt-4">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button type="submit">
            {movements ? "Add activities" : "Add activity"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
