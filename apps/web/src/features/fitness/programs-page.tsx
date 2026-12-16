"use client";
import Link from "next/link";
import { useState } from "react";
import { useProgramStart } from "./use-program-start";
import { CommandError } from "@/lib/use-command";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  Empty,
  Loading,
  ErrorState,
  PageHeading,
} from "@/components/ui/feedback";
import { FitnessSelect } from "./fitness-select";
import { trainingDayNames } from "./program-editor";
import type {
  TrainingProgram,
  ProgramWorkoutShortcut,
} from "@168hours/contracts";
export function programCadence(p: Pick<TrainingProgram, "trainingDays">) {
  return p.trainingDays.length
    ? [1, 2, 3, 4, 5, 6, 0]
        .filter((d) => p.trainingDays.includes(d))
        .map((d) => trainingDayNames[d]!.slice(0, 3))
        .join(" · ")
    : "Flexible rotation";
}
export function ProgramsPage() {
  const [status, setStatus] = useState<"all" | "active" | "paused">("all");
  return (
    <div className="form-stack fitness-program-page">
      <PageHeading
        title="Training programs"
        description="Give your saved workouts a repeatable order and keep track of what comes next."
      />
      <Link className="button primary" href="/fitness/programs/new">
        Create program
      </Link>
      <FitnessSelect
        label="Program status"
        value={status}
        onChange={(s) => setStatus(s as typeof status)}
        searchable={false}
        options={[
          { value: "active", label: "Active programs" },
          { value: "paused", label: "Paused programs" },
          { value: "all", label: "All programs" },
        ]}
      />
      <ProgramList status={status} />
    </div>
  );
}
export function NextProgramWorkout() {
  const q = useQuery({
    queryKey: ["fitness", "next-program-workout"],
    queryFn: () => api.getNextProgramWorkout(),
  });
  if (q.isError && !q.data)
    return (
      <p className="muted">
        Couldn’t load your next program workout.{" "}
        <button
          type="button"
          className="button"
          onClick={() => void q.refetch()}
        >
          Retry
        </button>
      </p>
    );
  const program = q.data?.program;
  return program ? (
    <ProgramShortcut key={program.id} program={program} />
  ) : null;
}

function ProgramShortcut({ program }: { program: ProgramWorkoutShortcut }) {
  const { begin, startWorkout, requestStart } = useProgramStart(program);
  const path = `/fitness/programs/${program.id}`;
  return (
    <section
      aria-label="Next program workout"
      className="fitness-program-shortcut"
    >
      <div className="row between">
        <div>
          <Link className="text-small" href={path}>
            Next in {program.title}
          </Link>
          <h2>{program.next.title}</h2>
        </div>
        <button
          className="button"
          disabled={begin.isPending || startWorkout.checking}
          onClick={requestStart}
        >
          Start workout
        </button>
      </div>
      <CommandError command={begin} />
      {startWorkout.dialog}
    </section>
  );
}
function ProgramList({ status }: { status: "all" | "active" | "paused" }) {
  const q = useInfiniteQuery({
    queryKey: ["fitness", "programs", status],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.getTrainingPrograms({
        paused: status,
        limit: 20,
        cursor: pageParam,
      }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  if (q.isPending) return <Loading />;
  if (!q.data)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  return (
    <>
      <div className="fitness-cards">
        {q.data.pages
          .flatMap((p) => p.items)
          .map((p) => (
            <Link
              className="panel fitness-program-card"
              key={p.id}
              href={`/fitness/programs/${p.id}`}
            >
              <div className="fitness-program-card-heading">
                <strong>{p.title}</strong>
                {p.paused && (
                  <span className="fitness-program-status">Paused</span>
                )}
                {p.next.occurrence?.session && (
                  <span className="fitness-program-status">In progress</span>
                )}
              </div>
              <div className="fitness-program-card-next">
                <span className="muted text-small">
                  {p.next.occurrence?.session
                    ? "Current workout"
                    : "Next workout"}
                </span>
                <strong>{p.next.title}</strong>
              </div>
              <span className="muted text-small">
                {p.trainingDays.length
                  ? programCadence(p)
                  : "Flexible schedule"}{" "}
                · Workout {p.next.position + 1} of {p.steps.length}
              </span>
              <span className="muted text-small">
                Round {p.next.cycle} · {p.completedCount}{" "}
                {p.completedCount === 1 ? "workout" : "workouts"} completed
              </span>
            </Link>
          ))}
      </div>
      {!q.data.pages[0]?.items.length && (
        <Empty>
          {status === "all" ? "No programs yet." : `No ${status} programs.`}
        </Empty>
      )}
      {q.error && (
        <div className="fitness-library-load-error" role="alert">
          <p>
            {q.isFetchNextPageError
              ? "Couldn’t load more programs."
              : "Couldn’t refresh programs."}
          </p>
          <button
            type="button"
            className="button"
            disabled={q.isFetching}
            onClick={() =>
              void (q.isFetchNextPageError ? q.fetchNextPage() : q.refetch())
            }
          >
            {q.isFetchNextPageError
              ? "Retry loading programs"
              : "Retry refreshing programs"}
          </button>
        </div>
      )}
      {q.hasNextPage && !q.error && (
        <button
          className="button fitness-load-more-workouts"
          aria-busy={q.isFetchingNextPage}
          disabled={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
        >
          {q.isFetchingNextPage ? "Loading programs…" : "Load more programs"}
        </button>
      )}
    </>
  );
}
