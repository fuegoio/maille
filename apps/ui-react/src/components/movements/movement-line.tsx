import type { Movement } from "@maille/core/movements";

import { useRouter } from "@tanstack/react-router";
import { CircleDotDashed } from "lucide-react";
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
        <div className="relative mr-1 hidden size-4 shrink-0 sm:block">
          {/* Idle, the slot carries the status mark for incomplete movements
              (completed rows stay quiet — no mark means done); on hover it
              crossfades to the selection checkbox. Clicks on the idle slot
              bubble to the row link; the checkbox only intercepts on hover
              or when checked. */}
          {fields.includes("status") && movement.status === "incomplete" && (
            <span
              className={cn(
                "absolute inset-0 transition-opacity group-hover:opacity-0",
                checked && "opacity-0",
              )}
            >
              <CircleDotDashed className="size-4 shrink-0 text-warning" />
            </span>
          )}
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
              "pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100",
              checked && "pointer-events-auto opacity-100",
            )}
          />
        </div>
      )}

      {fields.includes("date") && (
        <LedgerDate date={movement.date} full={fullDate} />
      )}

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
