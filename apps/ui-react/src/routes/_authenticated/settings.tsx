import { createFileRoute } from "@tanstack/react-router";

import {
  PageBreadcrumbs,
  usePageBreadcrumbs,
} from "@/components/navigation/breadcrumbs";
import { GeneralSettingsForm } from "@/components/settings/general-settings-form";
import { PageBar } from "@/components/shared/page-bars";
import { LegacyTransactionTemplatesSettings } from "@/components/transactions/templates/legacy-migration";
import { TransactionTemplatesSettings } from "@/components/transactions/templates/settings";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const breadcrumbs = usePageBreadcrumbs({
    contextual: false,
    routeKey: "/settings",
    entries: [
      { key: "settings", label: "Settings", target: { to: "/settings" } },
    ],
  });

  return (
    <SidebarInset className="min-w-0">
      <PageBar>
        <SidebarTrigger className="mr-1" />
        <PageBreadcrumbs entries={breadcrumbs} />
      </PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-10 p-4 sm:p-6 lg:p-8">
          <section className="space-y-4">
            <div>
              <h1 className="font-serif text-2xl">Ledger settings</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose the defaults used to calculate and display your ledger.
              </p>
            </div>
            <GeneralSettingsForm />
          </section>
          <div className="border-t" />
          <LegacyTransactionTemplatesSettings />
          <TransactionTemplatesSettings />
        </div>
      </div>
    </SidebarInset>
  );
}
