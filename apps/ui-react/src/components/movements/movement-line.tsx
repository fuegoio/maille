import type { Movement } from "@maille/core/movements";

import { useRouter } from "@tanstack/react-router";
import { CircleCheck, CircleDotDashed } from "lucide-react";
import * as React from "react";

import { AccountLabel } from "@/components/accounts/account-label";
import { ContextLink } from "@/components/navigation/breadcrumbs";
import { AmountPairsValue } from "@/components/shared/amount-pairs";
import { LedgerDate } from "@/components/shared/ledger-date";
import { ledgerRowClassName } from "@/components/shared/ledger-table";
import { rowOutlineClasses } from "@/components/shared/row-outline";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

import { MOVEMENT_VIEW_FIELDS } from "./movement-view";

interface MovementLineProps {
  fields?: readonly string[];
  fullDate?: boolean;
  movement: Movement;
  checked: boolean;
  /** Outline sides when the row is checked or focused; absent otherwise. */
  outlineSides?: { top: boolean; bottom: boolean };
  /** Hide the checkbox in summary contexts; selection stays a table-only concern. */
  showCheckbox?: boolean;
  onCheckedChange: (event?: React.MouseEvent) => void;
}

export function MovementLine({
  movement,
  fields = MOVEMENT_VIEW_FIELDS,
  fullDate = false,
  checked,
  outlineSides,
  showCheckbox = true,
  onCheckedChange,
}: MovementLineProps) {
  const router = useRouter();

  return (
    <ContextLink
      key={movement.id}
      to="/movements/$id"
      params={{ id: movement.id }}
      className={cn(
        ledgerRowClassName,
        "group flex h-10 shrink-0 items-center gap-2 border-b pr-2 pl-5.5 text-sm lg:pr-6",
        outlineSides && rowOutlineClasses(outlineSides),
      )}
    >
      {showCheckbox && (
        <Checkbox
          checked={checked}
          onCheckedChange={(checked) =>
            checked != "indeterminate" && onCheckedChange()
          }
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onCheckedChange(e);
          }}
          className={cn(
            "mr-1 hidden opacity-0 transition-opacity group-hover:opacity-100 sm:flex",
            checked && "opacity-100",
          )}
        />
      )}

      {fields.includes("date") && (
        <LedgerDate date={movement.date} full={fullDate} />
      )}

      {fields.includes("status") &&
        (movement.status === "incomplete" ? (
          <CircleDotDashed className="size-4 shrink-0 text-warning" />
        ) : (
          <CircleCheck className="size-4 shrink-0 text-primary" />
        ))}

      {fields.includes("account") && (
        <Badge
          variant="outline"
          className="h-6 shrink-0 hover:bg-border/50 sm:mr-1"
          onClick={(e) => {
            e.preventDefault();
            void router.navigate({
              to: `/accounts/$id`,
              params: { id: movement.account },
            });
          }}
        >
          <AccountLabel accountId={movement.account} />
        </Badge>
      )}

      <div className="overflow-hidden font-medium text-ellipsis whitespace-nowrap text-foreground">
        {movement.name}
      </div>

      <div className="flex-1" />

      {fields.includes("amount") && (
        <AmountPairsValue
          pairs={[
            {
              dot:
                movement.amount > 0
                  ? "bg-activity-revenue"
                  : "bg-activity-expense",
              amount: movement.amount,
            },
          ]}
          hideZeros={false}
        />
      )}
    </ContextLink>
  );
}
