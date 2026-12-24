import { ACCOUNT_TYPES, AccountType } from "@maille/core/accounts";
import { useMemo } from "react";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAccounts, ACCOUNT_TYPES_NAME } from "@/stores/accounts";

import { AccountLabel } from "./account-label";

interface AccountSelectProps {
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  disabled?: boolean;
  movementsOnly?: boolean;
  /** Restrict the selectable accounts to these types. */
  types?: AccountType[];
  placeholder?: string;
  className?: string;
  id?: string;
}

export function AccountSelect({
  id,
  value,
  onChange,
  disabled = false,
  placeholder = "Account",
  movementsOnly = false,
  types,
  className,
}: AccountSelectProps) {
  const accounts = useAccounts((state) => state.accounts);

  const accountsToDisplay = useMemo(() => {
    if (movementsOnly) return accounts.filter((a) => a.movements);
    if (types) return accounts.filter((a) => types.includes(a.type));
    return accounts;
  }, [accounts, movementsOnly, types]);

  const accountTypesToDisplay = useMemo(() => {
    return ACCOUNT_TYPES.filter((accountType) => {
      return accountsToDisplay.filter((a) => a.type === accountType).length > 0;
    });
  }, [accountsToDisplay]);

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("min-w-32", className)}>
        <SelectValue
          placeholder={
            <div className="flex min-w-0 items-center">
              <div className="size-3.5 shrink-0 rounded-sm bg-muted-foreground/40" />
              <div className="ml-2 overflow-hidden font-medium text-ellipsis whitespace-nowrap">
                {placeholder}
              </div>
            </div>
          }
        />
      </SelectTrigger>
      <SelectContent>
        {accountTypesToDisplay.map((accountType) => (
          <SelectGroup key={accountType}>
            <SelectLabel>{ACCOUNT_TYPES_NAME[accountType]}</SelectLabel>
            {accountsToDisplay
              .filter((a) => a.type === accountType)
              .map((account) => (
                <SelectItem key={account.id} value={account.id}>
                  <AccountLabel accountId={account.id} />
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
