import type { FundAllocation } from "@maille/core/funds";

import { zodResolver } from "@hookform/resolvers/zod";
import { AccountType, type Account } from "@maille/core/accounts";
import { useNavigate } from "@tanstack/react-router";
import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import z from "zod";

import {
  accountAllocationRowsFrom,
  AccountAllocationsEditor,
  significantAccountAllocationRows,
  type AccountAllocationRow,
} from "@/components/funds/account-allocations-editor";
import { FundSelect } from "@/components/funds/fund-select";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAutomaticAccountDefaultFunds } from "@/hooks/use-account-default-funds";
import {
  deleteAccountMutation,
  updateAccountMutation,
} from "@/mutations/accounts";
import { setFundAllocationsMutation } from "@/mutations/funds";
import { useAuth } from "@/stores/auth";
import { useFunds } from "@/stores/funds";
import { useSync } from "@/stores/sync";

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
} from "../ui/alert-dialog";

const accountSettingsSchema = z.object({
  name: z.string().min(1, "Name is required"),
  startingBalance: z.number().nullable().optional(),
  startingCashBalance: z.number().nullable().optional(),
  movements: z.boolean(),
  defaultFund: z.string().nullable().optional(),
});

type AccountSettingsFormValues = z.infer<typeof accountSettingsSchema>;

export function AccountSettingsDialog({
  account,
  children,
}: {
  account: Account;
  children?: React.ReactNode;
}) {
  const mutate = useSync((state) => state.mutate);
  const user = useAuth((state) => state.user);
  const navigate = useNavigate();
  const funds = useFunds((state) => state.funds);
  const automaticDefaultFundId =
    useAutomaticAccountDefaultFunds().get(account.id) ?? null;
  const automaticDefaultFund = funds.find(
    (fund) => fund.id === automaticDefaultFundId,
  );

  // Funds cannot hold P&L money, so the opening allocation editor only
  // shows on balance accounts.
  const isBalanceAccount =
    account.type !== AccountType.EXPENSE &&
    account.type !== AccountType.REVENUE;

  const [allocationRows, setAllocationRows] = useState<AccountAllocationRow[]>(
    () =>
      accountAllocationRowsFrom(
        useFunds.getState().fundAllocations,
        account.id,
      ),
  );
  const [allocationError, setAllocationError] = useState<string | null>(null);

  // The dialog can stay mounted while the user navigates between accounts:
  // resync the rows when the focused account actually changes.
  const lastAccountId = useRef(account.id);
  useEffect(() => {
    if (lastAccountId.current === account.id) return;
    lastAccountId.current = account.id;
    setAllocationRows(
      accountAllocationRowsFrom(
        useFunds.getState().fundAllocations,
        account.id,
      ),
    );
  }, [account.id]);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AccountSettingsFormValues>({
    resolver: zodResolver(accountSettingsSchema),
    defaultValues: {
      name: account.name,
      startingBalance: account.startingBalance ?? null,
      startingCashBalance: account.startingCashBalance ?? null,
      movements: account.movements,
      defaultFund: account.defaultFund ?? null,
    },
  });

  const onSubmit = async (data: AccountSettingsFormValues) => {
    mutate({
      name: "updateAccount",
      mutation: updateAccountMutation,
      variables: {
        id: account.id,
        ...data,
      },
      rollbackData: {
        ...account,
      },
      events: [
        {
          type: "updateAccount",
          payload: {
            id: account.id,
            ...data,
          },
        },
      ],
    });

    // Replace this account's opening position across funds when it changed:
    // each touched fund gets its whole allocation list back, this account's
    // rows swapped for the draft. The server replays the ledger and rejects
    // over-claiming.
    if (isBalanceAccount) {
      const currentAllocations = useFunds
        .getState()
        .fundAllocations.filter(
          (allocation) => allocation.account === account.id,
        );
      const currentByFund = new Map<string, FundAllocation[]>();
      for (const allocation of currentAllocations) {
        const list = currentByFund.get(allocation.fund) ?? [];
        list.push(allocation);
        currentByFund.set(allocation.fund, list);
      }
      const nextByFund = new Map<string, FundAllocation[]>();
      for (const row of significantAccountAllocationRows(allocationRows)) {
        const list = nextByFund.get(row.fund) ?? [];
        list.push({
          id: row.id,
          fund: row.fund,
          account: account.id,
          amount: row.amount,
        });
        nextByFund.set(row.fund, list);
      }

      const amountsOf = (rows: { amount: number }[]) =>
        JSON.stringify(rows.map((row) => row.amount).sort((a, b) => a - b));

      const touchedFunds = new Set([
        ...currentByFund.keys(),
        ...nextByFund.keys(),
      ]);
      for (const fundId of touchedFunds) {
        const currentOnAccount = currentByFund.get(fundId) ?? [];
        const nextOnAccount = nextByFund.get(fundId) ?? [];
        if (amountsOf(currentOnAccount) === amountsOf(nextOnAccount)) {
          continue;
        }

        const others = useFunds
          .getState()
          .fundAllocations.filter(
            (allocation) =>
              allocation.fund === fundId && allocation.account !== account.id,
          );
        const allocations = [
          ...others.map((allocation) => ({
            id: allocation.id,
            account: allocation.account,
            amount: allocation.amount,
          })),
          ...nextOnAccount.map((row) => ({
            id: row.id,
            account: row.account,
            amount: row.amount,
          })),
        ];

        mutate({
          name: "setFundAllocations",
          mutation: setFundAllocationsMutation,
          variables: { fund: fundId, allocations },
          rollbackData: [...others, ...currentOnAccount],
          events: [
            {
              type: "updateFundAllocations",
              payload: { fund: fundId, allocations },
            },
          ],
        });
      }
    }
  };

  const handleDelete = async () => {
    mutate({
      name: "deleteAccount",
      mutation: deleteAccountMutation,
      variables: {
        id: account.id,
      },
      rollbackData: {
        ...account,
      },
      events: [
        {
          type: "deleteAccount",
          payload: {
            id: account.id,
          },
        },
      ],
    });
    await navigate({ to: "/accounts" });
  };

  const movementsEnabled = watch("movements");
  const draftStartingBalance = watch("startingBalance");

  return (
    <Dialog>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Account settings</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FieldGroup>
            <Field>
              <FieldLabel>Name</FieldLabel>
              <FieldContent>
                <Controller
                  name="name"
                  control={control}
                  render={({ field }) => (
                    <Input
                      {...field}
                      placeholder="Account name"
                      className={errors.name ? "border-destructive" : ""}
                    />
                  )}
                />
                <FieldError errors={[errors.name]} />
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>Starting balance</FieldLabel>
              <FieldContent>
                <Controller
                  name="startingBalance"
                  control={control}
                  render={({ field }) => (
                    <AmountInput
                      value={field.value ?? 0}
                      onChange={field.onChange}
                      mode="field"
                    />
                  )}
                />
                <FieldDescription>
                  The initial balance of this account in{" "}
                  {format(user!.startingDate, "MMMM yyyy")}.
                </FieldDescription>
              </FieldContent>
            </Field>

            {isBalanceAccount && (
              <AccountAllocationsEditor
                accountId={account.id}
                startingBalance={draftStartingBalance ?? 0}
                rows={allocationRows}
                onChange={setAllocationRows}
                onErrorChange={setAllocationError}
              />
            )}

            {isBalanceAccount && (
              <Field>
                <FieldLabel>Default fund</FieldLabel>
                <FieldContent>
                  <Controller
                    name="defaultFund"
                    control={control}
                    render={({ field }) => (
                      <FundSelect
                        value={field.value ?? null}
                        onValueChange={field.onChange}
                        allowEmpty
                        emptyLabel="Automatic"
                      />
                    )}
                  />
                  <FieldDescription>
                    New transactions on this account classify into this fund.
                    Automatic{" "}
                    {automaticDefaultFund
                      ? `classifies into ${automaticDefaultFund.name}, the fund holding the largest share of the balance.`
                      : "leaves new money untracked: no fund holds any of this account's balance."}
                  </FieldDescription>
                </FieldContent>
              </Field>
            )}

            <FieldSeparator />
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel>Movements enabled</FieldLabel>
                <FieldDescription>
                  Enable to allow movements for this account
                </FieldDescription>
              </FieldContent>
              <Controller
                name="movements"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </Field>

            <Field
              className={
                movementsEnabled ? "" : "pointer-events-none opacity-50"
              }
            >
              <FieldLabel>Starting cash balance</FieldLabel>
              <FieldContent>
                <Controller
                  name="startingCashBalance"
                  control={control}
                  render={({ field }) => (
                    <AmountInput
                      value={field.value ?? 0}
                      onChange={field.onChange}
                      mode="field"
                      disabled={!movementsEnabled}
                    />
                  )}
                />
                <FieldDescription>
                  The initial cash balance for this account in{" "}
                  {format(user!.startingDate, "MMMM yyyy")}.
                </FieldDescription>
              </FieldContent>
            </Field>
          </FieldGroup>

          <DialogFooter>
            {!account.default && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="destructive">
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete account</AlertDialogTitle>
                    <AlertDialogDescription>
                      Are you sure you want to delete this account? This action
                      cannot be undone and will remove all transactions from or
                      to this account.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleDelete}
                      variant="destructive"
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <div className="flex-1" />
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <DialogClose asChild>
              <Button
                type="submit"
                disabled={isSubmitting || allocationError !== null}
              >
                {isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </DialogClose>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
