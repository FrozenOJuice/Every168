"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";
import { groceryTripInput, type GroceryList } from "@168hours/contracts";
import { localInputToInstant, localDate } from "@168hours/domain-utils";
import { Form, Field, Submit, useZodForm } from "@/components/ui/form";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { useMe } from "@/features/identity/me";
import { CalendarSourcePicker } from "@/features/workspace/calendar-source-picker";
import type { CalendarSchedulerProps } from "@/features/workspace/calendar-scheduling";
import { calendarHref } from "@/features/planning/calendar-layout";
import { formatDate, formatTime, localTimeField } from "@/lib/format";
import { useMeasurementApi, useFoodWritePending } from "./food-write-provider";
import { FoodDialog, invalidateFood, useFoodDirty } from "./food-shared";

export function GroceryTripForm({
  list: initialList,
  context,
  onSaved,
}: {
  list: GroceryList;
  context: CalendarSchedulerProps["context"];
  onSaved: CalendarSchedulerProps["onScheduled"];
}) {
  const [list] = useState(initialList);
  const api = useMeasurementApi(),
    cache = useQueryClient(),
    pending = useFoodWritePending();
  const timezone = context.timezone;
  const start = `${context.date}T${String(Math.floor((context.minute ?? 540) / 60)).padStart(2, "0")}:${String((context.minute ?? 540) % 60).padStart(2, "0")}`;
  const end = new Date(
    Date.parse(start + "Z") + (context.durationMinutes ?? 60) * 60000,
  )
    .toISOString()
    .slice(0, 16);
  const schema = z
    .object({
      start: localTimeField(timezone),
      end: localTimeField(timezone),
      notes: groceryTripInput.shape.notes,
    })
    .refine(
      (v) => {
        try {
          return groceryTripInput.safeParse({
            startsAt: localInputToInstant(v.start, timezone),
            endsAt: localInputToInstant(v.end, timezone),
            notes: v.notes,
          }).success;
        } catch {
          return true;
        }
      },
      { path: ["end"], message: "End must be after start and within 31 days." },
    );
  const form = useZodForm(schema, { start, end, notes: null });
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={pending}
      onSubmit={async (v, key) => {
        const trip = await api.scheduleGroceryTrip(
          list.id,
          groceryTripInput.parse({
            startsAt: localInputToInstant(v.start, timezone),
            endsAt: localInputToInstant(v.end, timezone),
            notes: v.notes,
          }),
          list.version,
          key,
        );
        await invalidateFood(cache);
        onSaved({
          date: localDate(trip.block.startsAt, timezone),
          message: "Shopping trip scheduled",
        });
      }}
    >
      <h3>{list.name}</h3>
      <div className="form-grid">
        <Field name="start" label="Start" type="datetime-local" required />
        <Field name="end" label="End" type="datetime-local" required />
      </div>
      <Submit>Schedule shopping</Submit>
    </Form>
  );
}
export function GroceryTripSchedule({
  list,
  date,
  onClose,
}: {
  list: GroceryList;
  date: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const {
    preferences: { timezone },
  } = useMe();
  return (
    <FoodDialog title="Schedule shopping" onClose={onClose}>
      <GroceryTripForm
        list={list}
        context={{ date, timezone }}
        onSaved={(result) => {
          onClose();
          router.push(
            `/food?view=groceries&date=${result.date}&groceryId=${list.id}`,
          );
        }}
      />
    </FoodDialog>
  );
}
export function GroceryTrips({ listId }: { listId: string }) {
  const api = useMeasurementApi();
  const {
    preferences: { timezone, timeFormat },
  } = useMe();
  const q = useQuery({
    queryKey: ["food", "grocery-list-trips", listId],
    queryFn: () => api.getGroceryListTrips(listId),
  });
  if (q.isPending) return <Loading />;
  if (q.error)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  if (!q.data.length) return null;
  return (
    <section className="form-stack" aria-label="Shopping trips">
      <h3>Scheduled shopping</h3>
      {q.data.map((trip) => (
        <Link
          className="button grocery-list-preview"
          key={trip.id}
          href={calendarHref(localDate(trip.block.startsAt, timezone), "day")}
        >
          <span>
            {formatDate(localDate(trip.block.startsAt, timezone), {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
          <span>
            {formatTime(trip.block.startsAt, timezone, false, timeFormat)} –{" "}
            {formatTime(trip.block.endsAt, timezone, false, timeFormat)}
          </span>
        </Link>
      ))}
    </section>
  );
}
export function CalendarGroceryScheduler(props: CalendarSchedulerProps) {
  const api = useMeasurementApi();
  const [search, setSearch] = useState("");
  const [list, setList] = useState<GroceryList | null>(null);
  const q = useInfiniteQuery({
    queryKey: ["food", "grocery-lists", "scheduler", search],
    queryFn: ({ pageParam }) =>
      api.getGroceryLists({ limit: 20, cursor: pageParam, search }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  if (list)
    return (
      <FoodDialog title="Schedule shopping" onClose={props.onClose}>
        <GroceryTripForm
          list={list}
          context={props.context}
          onSaved={props.onScheduled}
        />
      </FoodDialog>
    );
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <CalendarSourcePicker
      title="Schedule shopping"
      searchLabel="Search grocery lists"
      search={search}
      onSearch={setSearch}
      choices={items.map((l) => ({
        id: l.id,
        title: l.name,
        detail: `${l.items.length} items`,
      }))}
      loading={q.isPending}
      error={q.error}
      onRetry={() => void q.refetch()}
      emptyMessage="No grocery lists found."
      onSelect={(id) => setList(items.find((l) => l.id === id)!)}
      onClose={props.onClose}
      onLoadMore={q.hasNextPage ? () => void q.fetchNextPage() : undefined}
      loadingMore={q.isFetchingNextPage}
    />
  );
}
