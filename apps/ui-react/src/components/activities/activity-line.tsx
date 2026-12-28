import { ActivityType, type Activity } from "@maille/core/activities";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleDashed,
  CircleDotDashed,
  TrendingDown,
} from "lucide-react";
import * as React from "react";

import { AccountLabel } from "@/components/accounts/account-label";
import { ContextLink } from "@/components/navigation/breadcrumbs";
import { EntityIcon } from "@/components/shared/entity-icon";
import { LedgerDate } from "@/components/shared/ledger-date";
import { ledgerRowClassName } from "@/components/shared/ledger-table";
import { rowOutlineClasses } from "@/components/shared/row-outline";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { cn } from "@/lib/utils";
import { useActivities } from "@/stores/activities";
import { useProjects } from "@/stores/projects";

import type { ActivityViewField } from "./activity-view";

import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
import { ActivityAmountsValue } from "./activity-amounts";
import {
  ACTIVITY_VIEW_FIELDS,
  visibleActivityAmountTypes,
} from "./activity-view";

interface ActivityLineProps {
  activity: Activity;
  onCheckedChange: (event?: React.MouseEvent) => void;
  checked?: boolean;
  /** Outline sides when the row is checked or focused; absent otherwise. */
  outlineSides?: { top: boolean; bottom: boolean };
  /** Hide the checkbox in summary contexts; selection stays a table-only concern. */
  showCheckbox?: boolean;
  accountFilter?: string | null;
  /** A quick filter's activity type; other types' amounts stay hidden. */
  activityTypeFilter?: ActivityType | null;
  /** Row fields to render; defaults to every field of the view system. */
  fields?: readonly ActivityViewField[];
  fullDate?: boolean;
  /** Show the activity's transactions under the row. */
  showTransactions?: boolean;
  hideProject?: boolean;
}

export function ActivityLine({
  activity,
  onCheckedChange,
  checked = false,
  outlineSides,
  showCheckbox = true,
  accountFilter = null,
  activityTypeFilter = null,
  fields = ACTIVITY_VIEW_FIELDS,
  fullDate = false,
  showTransactions = false,
  hideProject = false,
}: ActivityLineProps) {
  const currencyFormatter = useCurrencyFormatter();
  const categories = useActivities((state) => state.activityCategories);
  const subcategories = useActivities((state) => state.activitySubcategories);
  const getProjectById = useProjects((state) => state.getProjectById);

  const showField = (field: ActivityViewField) => fields.includes(field);

  const transactions = activity.transactions.filter((t) =>
    accountFilter !== null
      ? t.fromAccount === accountFilter || t.toAccount === accountFilter
      : true,
  );

  const hasTransactions = showTransactions && transactions.length > 0;

  const getStatusIcon = () => {
    if (activity.status === "scheduled") {
      return <CircleDashed className="size-4 shrink-0 text-muted-foreground" />;
    }
    return <CircleDotDashed className="size-4 shrink-0 text-warning" />;
  };

  const getCategoryName = () => {
    if (activity.category === null) return null;
    const category = categories.find((c) => c.id === activity.category);
    if (!category) return null;

    return (
      <>
        <EntityIcon
          value={category.emoji}
          color={category.color}
          className="sm:mr-0.5"
        />
        <span className="hidden sm:inline">{category.name}</span>
      </>
    );
  };

  const getSubcategoryName = () => {
    if (activity.subcategory === null) return null;
    const subcategory = subcategories.find(
      (c) => c.id === activity.subcategory,
    );
    if (!subcategory) return null;
    return (
      <>
        <EntityIcon
          value={subcategory.emoji}
          color={subcategory.color}
          className="sm:mr-0.5"
        />
        <span className="hidden sm:inline">{subcategory.name}</span>
      </>
    );
  };

  return (
    <div
      className={cn(
        ledgerRowClassName,
        "group relative block shrink border-b pl-1",
        hasTransactions ? "pb-2" : "h-10",
        outlineSides && rowOutlineClasses(outlineSides),
      )}
    >
      {/* Stretched link: the row itself must not be an anchor, because the
          category/subcategory/project badges below are links too. */}
      <ContextLink
        to="/activities/$id"
        params={{ id: activity.id }}
        aria-label={activity.name}
        className="absolute inset-0 focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
      />
      <div className="flex h-10 items-center gap-2 pr-2 pl-4.5 text-sm lg:pr-6">
        {showCheckbox && (
          <div className="pointer-events-none relative mr-1 hidden size-4 shrink-0 sm:block">
            {/* Idle, the slot carries the status mark for non-completed
                activities (completed rows stay quiet — no mark means done);
                on hover it crossfades to the selection checkbox. Clicks pass
                through to the row link unless the checkbox is active. */}
            {showField("status") && activity.status !== "completed" && (
              <span
                className={cn(
                  "absolute inset-0 transition-opacity group-hover:opacity-0",
                  checked && "opacity-0",
                )}
              >
                {getStatusIcon()}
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

        {showField("date") && (
          <LedgerDate date={activity.date} full={fullDate} />
        )}

        {activity.depreciation != null && (
          <TrendingDown
            aria-label="Generated by a depreciation schedule"
            className="mr-1 size-3.5 shrink-0 text-muted-foreground"
          />
        )}

        <div className="mr-1 min-w-0 overflow-hidden font-medium text-ellipsis whitespace-nowrap">
          {activity.name}
        </div>

        <div className="flex-1" />

        <div className="mr-2 flex min-w-0 items-center">
          {showField("category") &&
            activity.category !== null &&
            getCategoryName() && (
              <Badge
                variant="outline"
                asChild
                className="relative z-10 h-6 [a]:hover:bg-border/50"
                onClick={(e) => {
                  e.stopPropagation();
                }}
              >
                <Link to={`/categories/$id`} params={{ id: activity.category }}>
                  {getCategoryName()}
                </Link>
              </Badge>
            )}

          {showField("subcategory") &&
            activity.subcategory !== null &&
            getSubcategoryName() && (
              <>
                <ChevronRight className="mx-1 size-4 text-muted-foreground" />
                <Badge
                  variant="outline"
                  asChild
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 h-6 [a]:hover:bg-border/50"
                >
                  <Link
                    to={`/categories/$id/subcategories/$subcategoryId`}
                    params={{
                      id: activity.category!,
                      subcategoryId: activity.subcategory,
                    }}
                  >
                    {getSubcategoryName()}
                  </Link>
                </Badge>
              </>
            )}

          {showField("project") &&
            activity.project !== null &&
            !hideProject &&
            getProjectById(activity.project) && (
              <>
                <div className="mx-3 h-4 w-px bg-border" />
                <Badge
                  variant="secondary"
                  asChild
                  className="relative z-10 h-6 [a]:hover:bg-border/50"
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                >
                  <Link to={`/projects/$id`} params={{ id: activity.project }}>
                    <EntityIcon
                      value={getProjectById(activity.project)!.emoji}
                    />
                    <span className="hidden truncate sm:inline">
                      {getProjectById(activity.project)!.name}
                    </span>
                  </Link>
                </Badge>
              </>
            )}
        </div>

        <ActivityAmountsValue
          amounts={activity.amounts}
          types={visibleActivityAmountTypes(fields, activityTypeFilter)}
          className="text-sm"
        />
      </div>

      {hasTransactions && (
        <ul
          aria-label={`Transactions for ${activity.name}`}
          className={cn(
            "pointer-events-none pr-2 pl-[calc(1.625rem+var(--tree-checkbox)+var(--tree-date)+var(--tree-status))] text-xs text-muted-foreground lg:pr-6",
            showField("date")
              ? fullDate
                ? "[--tree-date:7rem]"
                : "[--tree-date:2.75rem] lg:[--tree-date:4rem]"
              : "[--tree-date:0rem]",
            // The status mark lives in the checkbox slot now, so the name
            // position no longer depends on the status field; the indent
            // keeps the sub-list aligned under the name as before.
            "[--tree-status:-1.5rem]",
            showCheckbox
              ? "[--tree-checkbox:0rem] sm:[--tree-checkbox:1.75rem]"
              : "[--tree-checkbox:0rem]",
          )}
        >
          {transactions.map((transaction) => (
            <li
              key={transaction.id}
              className="relative flex h-8 items-center gap-3 pl-5 before:absolute before:inset-y-0 before:left-0 before:border-l before:border-border/70 after:absolute after:top-[calc(50%-0.375rem)] after:left-0 after:w-3 after:origin-top-left after:rotate-30 after:border-t after:border-border/70 first:before:-top-2 last:before:bottom-[calc(50%+0.375rem)]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <AccountLabel accountId={transaction.fromAccount} size="sm" />
                <span className="shrink-0">to</span>
                <AccountLabel accountId={transaction.toAccount} size="sm" />
              </div>
              <div className="shrink-0 text-right font-mono whitespace-nowrap tabular-nums">
                {currencyFormatter.format(transaction.amount)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
