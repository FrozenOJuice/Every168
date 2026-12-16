"use client";
import { zonedDateTimeFormat } from "@168hours/domain-utils";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { useMe } from "@/features/identity/me";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { idSchema, workoutResumeInput } from "@168hours/contracts";
import { useCommand, CommandError } from "@/lib/use-command";
import { invalidateFitness } from "./fitness-cache";
export function ActiveWorkouts({ empty }: { empty?: ReactNode } = {}) {
  const {
    user,
    preferences: { timezone },
  } = useMe();
  const router = useRouter();
  const cache = useQueryClient();
  const resume = useCommand({
    persistence: {
      key: `168hours:resume-workout:${user.id}`,
      parse: (value) =>
        workoutResumeInput
          .extend({ id: idSchema, version: z.number().int().positive() })
          .parse(value),
    },
    mutationFn: (
      {
        id,
        version,
        resumedAt,
      }: { id: string; version: number; resumedAt: string },
      key: string,
    ) => api.resumeWorkout(id, resumedAt, version, key),
    onSuccess: ({ id }) => {
      cache.removeQueries({
        queryKey: ["fitness", "session", id],
        type: "inactive",
      });
      invalidateFitness(cache);
      router.push(`/fitness/session/${id}`);
    },
  });
  const query = useInfiniteQuery({
    queryKey: ["fitness", "active", "list"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.getWorkouts({ status: "active", limit: 10, cursor: pageParam }),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  if (query.isPending) return <Loading />;
  if (!query.data)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  return (
    <>
      <CommandError command={resume} />
      {!query.data.pages.some((page) => page.items.length) && empty}
      {query.data.pages
        .flatMap((page) => page.items)
        .map((workout) => {
          const lastPause = workout.pauses.at(-1);
          const paused = lastPause?.endsAt === null;
          const status = paused ? "Paused" : "In progress";
          return (
            <section
              key={workout.id}
              className="fitness-current"
              aria-label={`${status}: ${workout.title}`}
            >
              <div>
                <span className="fitness-state">{status}</span>
                <strong>{workout.title}</strong>
                {workout.program && (
                  <Link
                    className="text-small"
                    href={`/fitness/programs/${workout.program.id}`}
                  >
                    {workout.program.title}
                  </Link>
                )}
                <small>
                  {zonedDateTimeFormat(timezone, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(workout.startedAt))}
                </small>
              </div>
              {paused ? (
                <button
                  className="button primary"
                  disabled={resume.isPending}
                  onClick={() =>
                    resume.mutate({
                      id: workout.id,
                      version: workout.version,
                      resumedAt: new Date().toISOString(),
                    })
                  }
                >
                  Resume workout
                </button>
              ) : (
                <Link
                  className="button primary"
                  href={`/fitness/session/${workout.id}`}
                >
                  Continue workout
                </Link>
              )}
            </section>
          );
        })}
      {query.error && (
        <div className="fitness-library-load-error" role="alert">
          <p>
            {query.isFetchNextPageError
              ? "Couldn’t load more active workouts."
              : "Couldn’t refresh active workouts."}
          </p>
          <button
            type="button"
            className="button"
            disabled={query.isFetching}
            onClick={() =>
              void (query.isFetchNextPageError
                ? query.fetchNextPage()
                : query.refetch())
            }
          >
            Retry active workouts
          </button>
        </div>
      )}
      {query.hasNextPage && !query.error && (
        <button
          className="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          More active workouts
        </button>
      )}
    </>
  );
}
/** Check fresh state at the point of starting; an existing session is always a choice. */
export function useWorkoutStart() {
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const action = useRef<(() => void) | null>(null);
  const request = async (start: () => void, continuing = false) => {
    if (checking) return;
    if (continuing) {
      start();
      return;
    }
    action.current = start;
    setChecking(true);
    setError(null);
    try {
      const active = await api.getWorkouts({ status: "active", limit: 1 });
      if (active.items.length) setOpen(true);
      else start();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause
          : new Error("Could not check active workouts."),
      );
    } finally {
      setChecking(false);
    }
  };
  return {
    checking,
    request,
    dialog: (
      <>
        {error && (
          <ErrorState
            error={error}
            retry={() => {
              if (action.current) void request(action.current);
            }}
          />
        )}
        {open && (
          <Dialog
            title="You have a workout in progress"
            onClose={() => setOpen(false)}
          >
            <ActiveWorkouts />
            <div className="row">
              <button className="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  setOpen(false);
                  action.current?.();
                }}
              >
                Start another workout
              </button>
            </div>
          </Dialog>
        )}
      </>
    ),
  };
}
