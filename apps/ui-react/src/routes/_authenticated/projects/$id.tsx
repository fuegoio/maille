import type { Project } from "@maille/core/projects";

import { ActivityType } from "@maille/core/activities";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import {
  createStandardSchemaV1,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from "nuqs";
import { useState } from "react";

import type { ActivitiesFilters } from "@/types/activities";

import { ActivitiesTable } from "@/components/activities/activities-table";
import { ActivityViewSettingsButton } from "@/components/activities/activity-view-settings-button";
import { AddActivityButton } from "@/components/activities/add-activity-button";
import { ExportActivitiesButton } from "@/components/activities/export-activities-button";
import { FilterActivitiesButton } from "@/components/activities/filters/filter-activities-button";
import {
  PageBreadcrumbs,
  usePageBreadcrumbs,
} from "@/components/navigation/breadcrumbs";
import { ProjectSettingsDialog } from "@/components/projects/project-settings-dialog";
import { ProjectSummary } from "@/components/projects/project-summary";
import { DeletedRedirect } from "@/components/shared/deleted-redirect";
import { EntityIcon } from "@/components/shared/entity-icon";
import { ViewActions } from "@/components/shared/view-actions";
import { Button } from "@/components/ui/button";
import { SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { SummaryPanel } from "@/components/ui/summary-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomViewActions } from "@/components/views/custom-view-actions";
import { useViewMutations } from "@/components/views/view-mutations";
import { ViewSelect } from "@/components/views/view-select";
import {
  CustomViewTabs,
  CustomViewTabsContent,
  useSelectedView,
} from "@/components/views/view-tabs";
import { useIsMobile } from "@/hooks/use-mobile";
import { ActivityIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { useActivities } from "@/stores/activities";
import { useProjects } from "@/stores/projects";

/** The summary panel's filters, so they survive navigating away and back. */
const filterParsers = {
  type: parseAsStringEnum(Object.values(ActivityType)),
  category: parseAsString,
  subcategory: parseAsString,
};

const searchParsers = {
  /** "activities", or a custom view's id. */
  view: parseAsString,
  ...filterParsers,
};

export const Route = createFileRoute("/_authenticated/projects/$id")({
  component: ProjectPageRoute,
  validateSearch: createStandardSchemaV1(searchParsers, {
    partialOutput: true,
  }),
  loader: async ({ params }) => {
    const projects = useProjects.getState().projects;
    const project = projects.find((p) => p.id === params.id);
    if (!project) {
      throw notFound();
    }

    return { project };
  },
});

function ProjectPageRoute() {
  const projectId = Route.useParams().id;
  const project = useProjects((state) => state.getProjectById(projectId));
  if (!project) {
    return <DeletedRedirect target={{ to: "/projects" }} />;
  }

  return <ProjectPage project={project} />;
}

function ProjectPage({ project }: { project: Project }) {
  const projectId = project.id;
  const navigate = useNavigate();
  const { view } = Route.useSearch();
  const selectedTab = view ?? "activities";
  const activities = useActivities((state) => state.activities);
  const projectActivities = activities.filter((a) => a.project === projectId);

  const isMobile = useIsMobile();
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(!isMobile);

  // The summary panel's filters live in the URL so they are still active
  // after opening an activity and going back.
  const [{ type, category, subcategory }, setFilters] = useQueryStates(
    filterParsers,
    { history: "push" },
  );

  const activitiesFilters: ActivitiesFilters = {
    activityType: type ?? undefined,
    category: category ?? undefined,
    subcategory: subcategory ?? undefined,
  };

  const setActivitiesFilters = (filters: ActivitiesFilters) =>
    setFilters({
      type: filters.activityType ?? null,
      category: filters.category ?? null,
      subcategory: filters.subcategory ?? null,
    });

  const viewScope = { kind: "project", projectId } as const;
  const selectedCustomView = useSelectedView(viewScope, selectedTab);
  const { updateViewConfig } = useViewMutations();

  const breadcrumbs = usePageBreadcrumbs({
    contextual: false,
    routeKey: "/projects/$id",
    entries: [
      { key: "projects", label: "Projects", target: { to: "/projects" } },
      {
        key: `project:${projectId}`,
        label: (
          <span className="flex min-w-0 items-center gap-1.5">
            <EntityIcon value={project.emoji} />
            <span className="truncate">{project.name}</span>
          </span>
        ),
        title: project.name,
        target: { to: "/projects/$id", params: { id: projectId } },
      },
    ],
  });

  return (
    <SidebarInset className="@container flex-row">
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          summaryOpen && "hidden @min-[45rem]:flex",
        )}
      >
        <header className="flex h-12 shrink-0 items-center gap-2 border-b pr-4 pl-4">
          <SidebarTrigger className="mr-1" />
          <PageBreadcrumbs entries={breadcrumbs} />
          <div className="flex-1" />
          {selectedCustomView === null && (
            <AddActivityButton project={projectId} hotkey />
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Edit project"
            onClick={() => setShowSettingsDialog(true)}
          >
            <Settings />
          </Button>

          <ProjectSettingsDialog
            project={project}
            open={showSettingsDialog}
            onOpenChange={setShowSettingsDialog}
          />
        </header>

        <Tabs
          value={selectedTab}
          onValueChange={(value) =>
            navigate({
              to: ".",
              search: (prev) => ({
                ...prev,
                view: value === "activities" ? undefined : value,
              }),
            })
          }
          className="min-h-0 flex-1"
        >
          <header className="@container flex h-11 shrink-0 items-center gap-2 border-b bg-muted/30 px-2 sm:pr-4 sm:pl-7">
            <ViewSelect
              className="sm:hidden"
              scope={viewScope}
              value={selectedTab}
              onSelect={(value) =>
                navigate({
                  to: ".",
                  search: (prev) => ({
                    ...prev,
                    view: value,
                  }),
                })
              }
              builtIn={[
                {
                  value: "activities",
                  label: "Activities",
                  icon: ActivityIcon,
                },
              ]}
            />
            <TabsList
              height="full"
              className="hidden min-w-0 justify-start overflow-x-auto overflow-y-hidden sm:ml-5 sm:flex [&_[data-slot=tabs-trigger]]:after:bottom-0"
            >
              <TabsTrigger value="activities">
                <ActivityIcon />
                Activities
              </TabsTrigger>
              <CustomViewTabs
                scope={viewScope}
                onSelect={(value) =>
                  navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, view: value }),
                  })
                }
              />
            </TabsList>
            <div className="flex-1" />
            {selectedCustomView !== null ? (
              <CustomViewActions
                view={selectedCustomView}
                onConfigChange={(config) =>
                  updateViewConfig(selectedCustomView, config)
                }
                onDeleted={() =>
                  navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, view: undefined }),
                  })
                }
              />
            ) : (
              <>
                <ViewActions>
                  <FilterActivitiesButton viewId="project-detail" />
                  <ActivityViewSettingsButton
                    viewId="project-detail"
                    hideProject
                  />
                  <ExportActivitiesButton
                    viewId="project-detail"
                    activities={projectActivities}
                  />
                </ViewActions>
              </>
            )}
          </header>

          <TabsContent value="activities" className="flex h-full">
            <ActivitiesTable
              viewId="project-detail"
              activities={projectActivities}
              hideProject={true}
              activityTypeFilter={activitiesFilters.activityType}
              categoryFilter={activitiesFilters.category}
              subcategoryFilter={activitiesFilters.subcategory}
            />
          </TabsContent>

          <CustomViewTabsContent scope={viewScope} />
        </Tabs>
      </div>

      <SummaryPanel
        open={summaryOpen}
        onOpen={() => setSummaryOpen(true)}
        onClose={() => setSummaryOpen(false)}
      >
        <ProjectSummary
          project={project}
          activitiesFilters={activitiesFilters}
          onActivitiesFiltersChange={setActivitiesFilters}
        />
      </SummaryPanel>
    </SidebarInset>
  );
}
