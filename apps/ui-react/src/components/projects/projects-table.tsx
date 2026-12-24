import { ActivityType } from "@maille/core/activities";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { EntityIcon } from "@/components/shared/entity-icon";
import { ledgerRowClassName } from "@/components/shared/ledger-table";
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
import { ProjectIcon } from "@/lib/icons";
import { pluralize } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { getActivityTypeTotalForProject } from "@/logic/activities";
import { useActivities, ACTIVITY_TYPES_COLOR } from "@/stores/activities";
import { useProjects } from "@/stores/projects";

import { CreateProjectDialog } from "./create-project-dialog";

export function ProjectsTable() {
  const projects = useProjects((state) => state.projects);
  const activities = useActivities((state) => state.activities);
  const currencyFormatter = useCurrencyFormatter();

  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      return a.name.localeCompare(b.name);
    });
  }, [projects]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {sortedProjects.map((project) => (
        <Link
          key={project.id}
          to="/projects/$id"
          params={{ id: project.id }}
          className={cn(
            ledgerRowClassName,
            "group flex h-12 w-full items-center border-b px-4 sm:px-6",
          )}
        >
          <div className="flex items-center gap-2">
            <EntityIcon value={project.emoji} className="size-5" />
            <div className="text-sm font-medium whitespace-nowrap">
              {project.name}
            </div>
          </div>

          {project.startDate || project.endDate ? (
            <div className="ml-4 hidden text-sm text-muted-foreground sm:block">
              {project.startDate ? (
                <span>
                  {project.startDate instanceof Date
                    ? project.startDate.toLocaleDateString()
                    : new Date(project.startDate).toLocaleDateString()}
                </span>
              ) : null}
              {project.startDate && project.endDate ? <span> - </span> : null}
              {project.endDate ? (
                <span>
                  {project.endDate instanceof Date
                    ? project.endDate.toLocaleDateString()
                    : new Date(project.endDate).toLocaleDateString()}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="flex-1" />

          {/* Activities count */}
          <div className="mr-4 hidden w-32 items-center justify-end text-right font-mono text-sm text-muted-foreground lg:flex">
            {pluralize(
              activities.filter((a) => a.project === project.id).length,
              "activity",
              "activities",
            )}
          </div>

          {/* Revenue */}
          <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm sm:flex">
            <div
              className={cn(
                "mr-3 size-2.5 shrink-0 rounded-full",
                ACTIVITY_TYPES_COLOR[ActivityType.REVENUE],
              )}
            />
            <div className="flex-1 whitespace-nowrap">
              {currencyFormatter.format(
                getActivityTypeTotalForProject({
                  projectId: project.id,
                  activityType: ActivityType.REVENUE,
                  activities,
                }),
              )}
            </div>
          </div>

          {/* Investment */}
          <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm lg:flex">
            <div
              className={cn(
                "mr-3 size-2.5 shrink-0 rounded-full",
                ACTIVITY_TYPES_COLOR[ActivityType.INVESTMENT],
              )}
            />
            <div className="flex-1 whitespace-nowrap">
              {currencyFormatter.format(
                getActivityTypeTotalForProject({
                  projectId: project.id,
                  activityType: ActivityType.INVESTMENT,
                  activities,
                }),
              )}
            </div>
          </div>

          {/* Asset */}
          <div className="mr-4 hidden w-32 items-center pl-4 text-right font-mono text-sm lg:flex">
            <div
              className={cn(
                "mr-3 size-2.5 shrink-0 rounded-full",
                ACTIVITY_TYPES_COLOR[ActivityType.ASSET],
              )}
            />
            <div className="flex-1 whitespace-nowrap">
              {currencyFormatter.format(
                getActivityTypeTotalForProject({
                  projectId: project.id,
                  activityType: ActivityType.ASSET,
                  activities,
                }),
              )}
            </div>
          </div>

          {/* Expense */}
          <div className="mr-4 flex w-32 items-center pl-4 text-right font-mono text-sm">
            <div
              className={cn(
                "mr-3 size-2.5 shrink-0 rounded-full",
                ACTIVITY_TYPES_COLOR[ActivityType.EXPENSE],
              )}
            />
            <div className="flex-1 whitespace-nowrap">
              {currencyFormatter.format(
                getActivityTypeTotalForProject({
                  projectId: project.id,
                  activityType: ActivityType.EXPENSE,
                  activities,
                }),
              )}
            </div>
          </div>

          {/* Neutral */}
          <div className="hidden w-32 items-center pl-4 text-right font-mono text-sm lg:flex">
            <div
              className={cn(
                "mr-3 size-2.5 shrink-0 rounded-full",
                ACTIVITY_TYPES_COLOR[ActivityType.NEUTRAL],
              )}
            />
            <div className="flex-1 whitespace-nowrap">
              {currencyFormatter.format(
                getActivityTypeTotalForProject({
                  projectId: project.id,
                  activityType: ActivityType.NEUTRAL,
                  activities,
                }),
              )}
            </div>
          </div>
        </Link>
      ))}

      {projects.length === 0 && (
        <div className="flex flex-1 items-center justify-center">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ProjectIcon />
              </EmptyMedia>
              <EmptyTitle>No Projects Yet</EmptyTitle>
              <EmptyDescription>
                You haven&apos;t created any projects yet. Get started by
                creating your first project.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-2">
              <CreateProjectDialog>
                <Button>Create project</Button>
              </CreateProjectDialog>
            </EmptyContent>
          </Empty>
        </div>
      )}
    </div>
  );
}
