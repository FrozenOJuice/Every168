"use client";
import { useState } from "react";
import Link from "next/link";
import {
  useQuery,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { GoalWorkInput } from "@168hours/contracts";
import { useDomainDay } from "@/features/workspace/domain-day-context";
import { api } from "@/lib/api";
import { CommandError, useCommand } from "@/lib/use-command";
import { ErrorState, Loading } from "@/components/ui/feedback";

export function GoalWorkPanel({ goalId }: { goalId: string }) {
  const cache = useQueryClient();
  const { date } = useDomainDay();
  const [kind, setKind] = useState<GoalWorkInput["kind"] | null>(null);
  const [search, setSearch] = useState("");
  const work = useQuery({
    queryKey: ["goal-work", goalId],
    staleTime: 0,
    queryFn: () => api.getGoalWork(goalId),
  });
  const tasks = useInfiniteQuery({
    queryKey: ["tasks", "goal-picker", date, search],
    queryFn: ({ pageParam }) =>
      api.getTasks({
        date,
        q: search,
        status: "all",
        cursor: pageParam,
        limit: 20,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: kind === "task",
  });
  const routines = useQuery({
    queryKey: ["routines"],
    queryFn: api.getRoutines,
    enabled: kind === "routine",
  });
  const change = useCommand({
    mutationFn: (
      { input, linked }: { input: GoalWorkInput; linked: boolean },
      key: string,
    ) => api.setGoalWork(goalId, input, linked, key),
    onSuccess: () =>
      cache.invalidateQueries({ queryKey: ["goal-work", goalId] }),
  });
  if (!work.data)
    return work.error ? (
      <ErrorState error={work.error} retry={() => void work.refetch()} />
    ) : (
      <Loading />
    );
  const linked = [
    ...work.data.tasks.map((t) => ({
      kind: "task" as const,
      id: t.id,
      name: t.title,
      detail: t.archived
        ? "Archived"
        : {
            todo: "To do",
            in_progress: "In progress",
            done: "Done",
            skipped: "Skipped",
          }[t.status],
      href: `/tasks?task=${t.id}`,
    })),
    ...work.data.routines.map((r) => ({
      kind: "routine" as const,
      id: r.id,
      name: r.name,
      detail: `${r.checkedCount} of ${r.stepCount} steps · ${r.runCount} completed ${r.runCount === 1 ? "run" : "runs"}`,
      href: `/routines?routine=${r.id}`,
    })),
  ];
  const query = kind === "task" ? tasks : routines;
  const choices = (
    kind === "task"
      ? tasks.data?.pages.flatMap((p) =>
          p.items.map((t) => ({ id: t.id, name: t.title })),
        )
      : routines.data
          ?.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
          .map((r) => ({ id: r.id, name: r.name }))
  )?.filter(
    (item) => !linked.some((link) => link.kind === kind && link.id === item.id),
  );
  return (
    <div className="form-stack">
      {linked.length === 0 && (
        <p className="muted text-small">No tasks or routines linked.</p>
      )}
      {linked.map((item) => (
        <div className="row between" key={item.kind + item.id}>
          <div>
            <Link href={item.href}>{item.name}</Link>
            <div className="muted text-small">
              {item.kind === "task" ? "Task" : "Routine"} · {item.detail}
            </div>
          </div>
          <button
            type="button"
            className="button"
            disabled={change.isPending}
            aria-label={`Unlink ${item.name}`}
            onClick={() =>
              change.mutate({
                input: { kind: item.kind, itemId: item.id },
                linked: false,
              })
            }
          >
            Unlink
          </button>
        </div>
      ))}
      <div className="row">
        {(["task", "routine"] as const).map((type) => (
          <button
            type="button"
            className="button"
            aria-pressed={kind === type}
            key={type}
            onClick={() => {
              setKind(type === kind ? null : type);
              setSearch("");
            }}
          >
            Link {type}
          </button>
        ))}
      </div>
      {kind && (
        <div className="form-stack">
          <label className="field">
            Find a {kind}
            <input
              type="search"
              maxLength={160}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {query.error && (
            <ErrorState
              error={query.error}
              retry={() => void query.refetch()}
            />
          )}
          {query.isPending ? (
            <Loading />
          ) : (
            choices?.length === 0 && (
              <p className="muted text-small">No available matches.</p>
            )
          )}
          {choices?.map((item) => (
            <button
              key={item.id}
              type="button"
              className="button"
              disabled={change.isPending}
              aria-label={`Link ${item.name}`}
              onClick={() =>
                change.mutate({
                  input: { kind, itemId: item.id },
                  linked: true,
                })
              }
            >
              {item.name}
            </button>
          ))}
          {kind === "task" && tasks.hasNextPage && (
            <button
              className="button"
              disabled={tasks.isFetchingNextPage}
              onClick={() => void tasks.fetchNextPage()}
            >
              More tasks
            </button>
          )}
        </div>
      )}
      <CommandError command={change} />
    </div>
  );
}
