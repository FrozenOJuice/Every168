"use client";
import { useQueryClient } from "@tanstack/react-query";
import { instantSchema } from "@168hours/contracts";
import { api } from "@/lib/api";
import { useMe } from "@/features/identity/me";
import { invalidateFitness } from "./fitness-cache";
import { ActiveWorkouts, useWorkoutStart } from "./active-workouts";
import { features } from "@/lib/release";
import { NextProgramWorkout } from "./programs-page";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Plus, Star } from "lucide-react";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";

import { WorkoutSearch, useWorkoutSearch } from "./workout-search";
import { PlanCard } from "./workout-actions";
import { useWorkoutFavourites } from "./workout-favourites";
import { CommandError, useCommand } from "@/lib/use-command";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useFitnessNavigation } from "./fitness-navigation";
export function FitnessPage() {
  return (
    <div className="fitness-training-overview">
      <ActiveWorkouts
        empty={features.trainingPrograms ? <NextProgramWorkout /> : null}
      />
      <WorkoutsOverview />
    </div>
  );
}
const compactWorkoutsQuery = "(max-width: 900px)";
function subscribeWorkoutLayout(onChange: () => void) {
  const media = window.matchMedia(compactWorkoutsQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
function WorkoutsOverview() {
  const [favourites, setFavourites] = useState(false);
  const favourite = useWorkoutFavourites();
  const navigation = useFitnessNavigation();
  const cache = useQueryClient();
  const { user } = useMe();
  const start = useWorkoutStart();
  const quickStart = useCommand({
    persistence: {
      key: `168hours:quick-workout:${user.id}`,
      parse: (value) => instantSchema.parse(value),
    },
    mutationFn: (startedAt: string, key: string) =>
      api.startWorkout(
        { title: "Workout", startedAt, notes: null, linkedTimeBlockId: null },
        key,
      ),
    onSuccess: (workout) => {
      invalidateFitness(cache);
      navigation.openWorkout(
        `/fitness/session/${workout.id}`,
        undefined,
        "editor",
      );
    },
  });
  const compact = useSyncExternalStore(
    subscribeWorkoutLayout,
    () => window.matchMedia(compactWorkoutsQuery).matches,
    () => false,
  );
  const {
    search,
    setSearch,
    query: q,
  } = useWorkoutSearch(true, compact ? 4 : 6, false, favourites);
  const emptyLibrary =
    !!q.data &&
    !q.data.pages[0]?.items.length &&
    !search &&
    !favourites &&
    !q.error;
  const startButton = (label: string, primary = false) => (
    <button
      type="button"
      className={primary ? "button primary" : "button"}
      disabled={quickStart.isPending || start.checking}
      onClick={() =>
        void start.request(() => quickStart.mutate(new Date().toISOString()))
      }
    >
      {label}
    </button>
  );
  return (
    <div className="fitness-my-workouts">
      <section
        id="my-workouts"
        tabIndex={-1}
        aria-labelledby="my-workouts-heading"
      >
        <div className="fitness-section-heading">
          <div>
            <h2 id="my-workouts-heading">My workouts</h2>
          </div>
          <div
            className="fitness-workout-header-actions"
            role="group"
            aria-label="Workout actions"
          >
            {!emptyLibrary && q.data && startButton("Start an empty workout")}
            <Link
              className="button primary"
              href="/fitness/workout/new"
              aria-label="Create workout"
            >
              <Plus size={16} aria-hidden="true" />
              Create workout
            </Link>
          </div>
        </div>
        {start.dialog}
        <CommandError command={quickStart} />
        {!emptyLibrary && (
          <div className="action-row fitness-workout-filters">
            <WorkoutSearch
              value={search}
              onChange={setSearch}
              disabled={favourite.command.isPending}
            />
            <TooltipButton
              type="button"
              className="button fitness-favourites-toggle"
              aria-label="Favourites"
              aria-pressed={favourites}
              disabled={favourite.command.isPending}
              tooltip={favourites ? "Show all workouts" : "Show favourites"}
              onClick={() => setFavourites((value) => !value)}
            >
              <Star
                size={18}
                fill={favourites ? "currentColor" : "none"}
                aria-hidden="true"
              />
              Favourites
            </TooltipButton>
          </div>
        )}
        <CommandError command={favourite.command} />
        {q.isPending ? (
          <Loading />
        ) : q.isError && !q.data ? (
          <ErrorState error={q.error} retry={() => void q.refetch()} />
        ) : !q.data.pages[0]?.items.length ? (
          <Empty action={emptyLibrary && startButton("Start workout", true)}>
            {search.trim()
              ? "No workouts match your search."
              : favourites
                ? "No favourite workouts yet."
                : "No saved workouts yet."}
          </Empty>
        ) : (
          <div className="fitness-cards">
            {q.data.pages
              .flatMap((p) => p.items)
              .map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  onFavourite={favourite.toggle}
                  favouritePending={favourite.command.isPending}
                />
              ))}
          </div>
        )}
        {q.data && q.error && (
          <div className="fitness-library-load-error" role="alert">
            <p className="error">
              {q.isFetchNextPageError
                ? "Couldn’t load more workouts."
                : "Couldn’t refresh workouts. Your loaded workouts are still shown."}
            </p>
            <button
              type="button"
              className="button"
              disabled={q.isFetching}
              onClick={() =>
                void (q.isFetchNextPageError ? q.fetchNextPage() : q.refetch())
              }
            >
              {q.isFetching
                ? "Loading workouts…"
                : q.isFetchNextPageError
                  ? "Retry loading workouts"
                  : "Retry refreshing workouts"}
            </button>
          </div>
        )}
        {q.hasNextPage && !q.error && (
          <button
            type="button"
            className="button fitness-load-more-workouts"
            disabled={q.isFetchingNextPage}
            aria-busy={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? "Loading workouts…" : "Load more workouts"}
          </button>
        )}
      </section>
    </div>
  );
}
