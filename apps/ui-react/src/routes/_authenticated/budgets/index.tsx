import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { BudgetsTable } from "@/components/budgets/budgets-table";
import { CreateBudgetDialog } from "@/components/budgets/create-budget-dialog";
import {
  PageBreadcrumbs,
  usePageBreadcrumbs,
} from "@/components/navigation/breadcrumbs";
import { LedgerHeaderStrip, PageBar } from "@/components/shared/page-bars";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";

export const Route = createFileRoute("/_authenticated/budgets/")({
  component: BudgetsPage,
});

function BudgetsPage() {
  const breadcrumbs = usePageBreadcrumbs({
    contextual: false,
    routeKey: "/budgets",
    entries: [{ key: "budgets", label: "Budgets", target: { to: "/budgets" } }],
  });

  return (
    <SidebarInset className="min-w-0">
      <PageBar>
        <SidebarTrigger className="mr-1" />
        <PageBreadcrumbs entries={breadcrumbs} />
        <div className="flex-1" />
        <CreateBudgetDialog>
          <Button
            aria-label="New budget"
            className="w-8 px-0 sm:w-auto sm:px-2.5"
          >
            <Plus />
            <span className="hidden sm:inline">New budget</span>
          </Button>
        </CreateBudgetDialog>
      </PageBar>

      {/* gap-0: the strip's default gap-4 would offset the amount
          labels from the row's adjacent amount cells. */}
      <LedgerHeaderStrip className="gap-0">
        <div>Budget</div>
        <div className="flex-1" />
        <div className="hidden w-32 text-right sm:block">Available</div>
        <div className="hidden w-32 text-right lg:block">Spent</div>
        <div className="w-32 text-right">Remaining</div>
      </LedgerHeaderStrip>

      <BudgetsTable />
    </SidebarInset>
  );
}
