"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { idSchema } from "@168hours/contracts";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { EditorBack } from "@/components/ui/editor-heading";
import { DayWorkspace } from "@/features/workspace/day-workspace";
import { useDomainDay } from "@/features/workspace/domain-day-context";
import { api } from "@/lib/api";
import { TaskEditor } from "./task-editor";
import { TaskPageFormScope, invalidateTasks } from "./tasks-shared";

export function TaskCreatorPage() {
  const params = useSearchParams();
  const router = useRouter();
  const cache = useQueryClient();
  const { date } = useDomainDay();
  const dayLinks = useQuery({
    queryKey: ["tasks", "day-links", date],
    queryFn: () => api.getTaskDayLinks(date),
  });
  const projectParam = params.get("projectId");
  const parsedProject = idSchema.safeParse(projectParam);
  const projectId = parsedProject.success ? parsedProject.data : undefined;
  const project = useQuery({
    queryKey: ["tasks", "project", projectId],
    queryFn: () => api.getTaskProject(projectId!),
    enabled: !!projectId,
    refetchOnWindowFocus: false,
  });
  const origin = "https://every168.invalid";
  let destination: URL;
  try {
    destination = new URL(params.get("returnTo") ?? "/tasks", origin);
  } catch {
    destination = new URL("/tasks", origin);
  }
  if (destination.origin !== origin || destination.pathname !== "/tasks")
    destination = new URL("/tasks", origin);
  destination.searchParams.set("date", date);
  destination.searchParams.delete("task");
  const backHref = destination.pathname + destination.search;
  const backLabel =
    project.data && destination.searchParams.get("project") === projectId
      ? `Back to ${project.data.name}`
      : "Back to Tasks";
  return (
    <DayWorkspace
      domain="Tasks"
      creator
      activityScope={{
        sources: ["task", "task_time", "task_completion"],
        sourceLabels: ["Tasks"],
        plans: {
          blockIds: dayLinks.data?.blockIds ?? [],
          pending: dayLinks.isPending,
          error: dayLinks.error,
          retry: () => void dayLinks.refetch(),
        },
      }}
    >
      <section className="creator-page" aria-label="Create task">
        <h1 className="sr-only">Create task</h1>
        {projectParam && !projectId ? (
          <>
            <EditorBack label="Back to Tasks" href={backHref} />
            <Empty>Choose a valid project before creating a task.</Empty>
          </>
        ) : projectId && project.isPending ? (
          <Loading />
        ) : projectId && project.error && !project.data ? (
          <>
            <EditorBack label="Back to Tasks" href={backHref} />
            <ErrorState
              error={project.error}
              retry={() => void project.refetch()}
            />
          </>
        ) : (
          <TaskPageFormScope>
            <TaskEditor
              key={projectId ?? "standalone"}
              initialProject={project.data}
              initial={{ projectId: projectId ?? null, plannedDate: null }}
              back={{ href: backHref, label: backLabel }}
              onCancel={() => router.push(backHref)}
              onSaved={async () => {
                await invalidateTasks(cache);
                router.push(backHref);
              }}
            />
          </TaskPageFormScope>
        )}
      </section>
    </DayWorkspace>
  );
}
