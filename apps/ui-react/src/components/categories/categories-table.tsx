import { ActivityType } from "@maille/core/activities";
import { Link } from "@tanstack/react-router";
import { FolderTree } from "lucide-react";
import { useMemo } from "react";

import { EntityIcon } from "@/components/shared/entity-icon";
import {
  ledgerAmountClassName,
  ledgerRowClassName,
} from "@/components/shared/ledger-table";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useCurrencyFormatter } from "@/hooks/use-currency-formatter";
import { pluralize } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { useActivities } from "@/stores/activities";

import { CreateCategoryDialog } from "./create-category-dialog";

export function CategoriesTable() {
  const activityCategories = useActivities((state) => state.activityCategories);
  const activitySubcategories = useActivities(
    (state) => state.activitySubcategories,
  );
  const activities = useActivities((state) => state.activities);
  const currencyFormatter = useCurrencyFormatter();

  const sortedCategories = useMemo(() => {
    return [...activityCategories].sort((a, b) => {
      return a.name.localeCompare(b.name);
    });
  }, [activityCategories]);

  const sortedSubcategories = useMemo(() => {
    return [...activitySubcategories].sort((a, b) => {
      return a.name.localeCompare(b.name);
    });
  }, [activitySubcategories]);

  const getNumberOfActivities = (categoryId: string) => {
    return activities.filter((a) => a.category === categoryId).length;
  };

  const getTotalOfCategory = (categoryId: string) => {
    return activities
      .filter((a) => a.category === categoryId)
      .reduce(
        (acc, a) =>
          acc +
          a.amounts[ActivityType.REVENUE] -
          a.amounts[ActivityType.EXPENSE],
        0,
      );
  };

  const getNumberOfSubcategoryActivities = (subcategoryId: string) => {
    return activities.filter((a) => a.subcategory === subcategoryId).length;
  };

  const getTotalOfSubcategory = (subcategoryId: string) => {
    return activities
      .filter((a) => a.subcategory === subcategoryId)
      .reduce(
        (acc, a) =>
          acc +
          a.amounts[ActivityType.REVENUE] -
          a.amounts[ActivityType.EXPENSE],
        0,
      );
  };

  if (sortedCategories.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderTree />
            </EmptyMedia>
            <EmptyTitle>No categories yet</EmptyTitle>
            <EmptyDescription>
              Categories classify your activities; subcategories refine them.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <CreateCategoryDialog>
              <Button>Create a category</Button>
            </CreateCategoryDialog>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {sortedCategories.map((category) => {
        const subcategories = sortedSubcategories.filter(
          (subcategory) => subcategory.category === category.id,
        );
        return (
          <div key={category.id} className="border-b">
            <Link
              to="/categories/$id"
              params={{ id: category.id }}
              className={cn(
                ledgerRowClassName,
                "group flex h-11 w-full items-center px-4 sm:h-10 sm:px-6",
              )}
            >
              <div className="flex items-center gap-2">
                <EntityIcon
                  value={category.emoji}
                  color={category.color}
                  className="mr-2"
                />
                <div className="text-sm font-medium whitespace-nowrap">
                  {category.name}
                </div>
              </div>

              <div className="flex-1" />

              <div className="mr-4 text-sm text-muted-foreground">
                {pluralize(
                  getNumberOfActivities(category.id),
                  "activity",
                  "activities",
                )}
              </div>

              <div className={cn(ledgerAmountClassName, "w-32 text-sm")}>
                {currencyFormatter.format(getTotalOfCategory(category.id))}
              </div>
            </Link>

            {subcategories.length > 0 && (
              <ul
                aria-label={`Subcategories of ${category.name}`}
                className="px-4 sm:px-6"
              >
                {subcategories.map((subcategory) => (
                  // The trunk rail sits at the category icon's horizontal
                  // center (half of the 14px mark) and the first rail rises
                  // to 4px below the icon's bottom edge: the row is 44px
                  // tall below sm and 40px from sm, so the rise is
                  // (row - 14) / 2 - 4.
                  <li
                    key={subcategory.id}
                    className="relative flex h-11 items-stretch gap-2 pl-[1.375rem] before:absolute before:inset-y-0 before:left-[7px] before:border-l before:border-border/70 after:absolute after:top-[calc(50%-0.375rem)] after:left-[7px] after:w-3 after:origin-top-left after:rotate-30 after:border-t after:border-border/70 first:before:-top-[11px] last:before:bottom-[calc(50%+0.375rem)] sm:h-10 sm:first:before:-top-[9px]"
                  >
                    <Link
                      to={`/categories/$id/subcategories/$subcategoryId`}
                      params={{
                        id: category.id,
                        subcategoryId: subcategory.id,
                      }}
                      className={cn(
                        ledgerRowClassName,
                        // No gap: the activities cell keeps its mr-4, so
                        // it stays under the header strip's Activities
                        "flex flex-1 items-center",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <EntityIcon
                          value={subcategory.emoji}
                          color={subcategory.color}
                        />
                        <div className="text-sm font-medium whitespace-nowrap">
                          {subcategory.name}
                        </div>
                      </div>

                      <div className="flex-1" />

                      <div className="mr-4 text-sm text-muted-foreground">
                        {getNumberOfSubcategoryActivities(subcategory.id)}{" "}
                        activities
                      </div>

                      <div
                        className={cn(ledgerAmountClassName, "w-32 text-sm")}
                      >
                        {currencyFormatter.format(
                          getTotalOfSubcategory(subcategory.id),
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
