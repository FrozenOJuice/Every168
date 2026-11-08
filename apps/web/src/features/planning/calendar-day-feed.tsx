"use client";
import { Empty } from "@/components/ui/feedback";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CalendarSourceLink } from "./calendar-source-link";
import {
  Activity,
  CircleDot,
  CheckSquare,
  Droplet,
  Dumbbell,
  Scale,
  Utensils,
} from "lucide-react";
import type {
  CalendarActivity,
  CalendarActivityResult,
  CalendarItem,
  Week,
} from "@168hours/contracts";
import { useCalendarTime } from "./use-calendar-time";
import { CalendarRecord } from "./calendar-record";
import { CalendarItemButton } from "./calendar-item-button";
import { dayRecords } from "./calendar-layout";
import {
  itemsOnDate,
  type CalendarDisplayRecord,
  type CalendarFilter,
} from "./calendar-filters";
import { activityOnDate } from "./calendar-activity";
const icons = {
  activity: Activity,
  check: CheckSquare,
  droplet: Droplet,
  dumbbell: Dumbbell,
  scale: Scale,
  utensils: Utensils,
};
export function ActivityIcon({ name }: { name: string }) {
  const Icon = icons[name as keyof typeof icons] ?? CircleDot;
  return <Icon size={16} aria-hidden="true" />;
}
export function ActivityLink({
  entry,
  timezone,
  onOpen,
  next = false,
}: {
  entry: CalendarActivity;
  timezone: string;
  onOpen?: (entry: CalendarActivity) => void;
  next?: boolean;
}) {
  const { formatTime } = useCalendarTime();
  const content = next ? (
    <>
      <strong>Next · {formatTime(entry.occurredAt, timezone)}</strong>
      <span>
        {entry.status === "planned" ? "Planned" : "Recorded"}: {entry.title}
      </span>
    </>
  ) : (
    <>
      <span className="activity-record-heading">
        <ActivityIcon name={entry.icon} />
        <strong>{entry.title}</strong>
      </span>
      <span>
        {entry.kind === "task"
          ? "Any time"
          : formatTime(entry.occurredAt, timezone, true)}
        {entry.endsAt ? " – " + formatTime(entry.endsAt, timezone, true) : ""}
      </span>
      <span>{entry.summary}</span>
      <small>
        {entry.domain} ·{" "}
        {entry.status === "planned"
          ? "Planned"
          : entry.kind === "task"
            ? "Task"
            : entry.kind === "moment"
              ? "Moment"
              : entry.status === "draft"
                ? entry.domain === "Fitness"
                  ? "In progress"
                  : "Draft session"
                : "Recorded session"}
      </small>
    </>
  );
  const className = next
    ? "day-at-a-glance-next"
    : "calendar-record activity-record";
  return onOpen && !/^\/exercise(?:[/?#]|$)/.test(entry.href) ? (
    <button className={className} onClick={() => onOpen(entry)}>
      {content}
    </button>
  ) : (
    <CalendarSourceLink className={className} href={entry.href}>
      {content}
    </CalendarSourceLink>
  );
}
export function CalendarDayFeed({
  date,
  week,
  items,
  activity,
  filter,
  now,
  onOpen,
  onOpenActivity,
  emptyMessage = "No plans or activity for this day yet.",
}: {
  date: string;
  week: Week;
  items: CalendarItem[];
  activity: CalendarActivityResult;
  filter: CalendarFilter;
  now: string;
  onOpen: (record: CalendarDisplayRecord, date: string) => void;
  onOpenActivity?: (entry: CalendarActivity) => void;
  emptyMessage?: string;
}) {
  const { formatTime } = useCalendarTime();
  const workoutLinks = useQuery({
    queryKey: ["fitness", "day-links", date],
    queryFn: () => api.getFitnessDayLinks(date),
  });
  const domain = activityOnDate(activity.entries, date, week.timezone, filter);
  // A domain session and its accounting ledger are one activity, even when linked to a plan.
  const sourceKeys = new Set(
    domain.map((entry) => entry.source.type + ":" + entry.source.id),
  );
  const timed = dayRecords(week, date, filter).filter(
    (record) =>
      record.kind !== "entry" ||
      !record.item.sourceId ||
      !sourceKeys.has(record.item.sourceType + ":" + record.item.sourceId),
  );
  const feed = [
    ...timed.map((record) => ({
      key: record.kind + record.item.id,
      at: record.item.startsAt,
      end: record.item.endsAt,
      record,
      activity: null as CalendarActivity | null,
    })),
    ...domain
      .filter((entry) => entry.kind !== "task")
      .map((entry) => ({
        key: entry.source.type + entry.source.id,
        at: entry.occurredAt,
        end: entry.endsAt,
        record: null,
        activity: entry,
      })),
  ].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.key.localeCompare(b.key),
  );
  const anytime = itemsOnDate(items, date, filter);
  const datedTasks = domain.filter((entry) => entry.kind === "task");
  const upcoming = feed.filter(
    (entry) => Date.parse(entry.at) > Date.parse(now),
  );
  // Completion follows the scheduled workout's linked session, independently
  // of when its time was recorded. Other activity linked to a plan is not completion.
  const finishedWorkoutBlocks = new Set(
    workoutLinks.data?.completedBlockIds ?? [],
  );
  const workoutFinished = (entry: (typeof feed)[number]) =>
    entry.record?.kind === "block" &&
    finishedWorkoutBlocks.has(entry.record.item.id);
  const statusKnown = workoutLinks.isSuccess && !workoutLinks.error;
  const completionUnknown = (entry: (typeof feed)[number]) =>
    !statusKnown && entry.record?.kind === "block";
  const next = upcoming.find(
    (entry) => !completionUnknown(entry) && !workoutFinished(entry),
  );
  const groups = [
    {
      title: "Earlier",
      entries: feed.filter(
        (entry) => Date.parse(entry.end ?? entry.at) <= Date.parse(now),
      ),
    },
    {
      title: "Now",
      entries: feed.filter(
        (entry) =>
          Date.parse(entry.at) <= Date.parse(now) &&
          !!entry.end &&
          Date.parse(entry.end) > Date.parse(now),
      ),
    },
    {
      title: "Coming up",
      entries: upcoming,
    },
  ];
  const happeningNow = groups[1]!.entries.filter(
    (entry) => !completionUnknown(entry) && !workoutFinished(entry),
  );
  return (
    <section className="calendar-day-feed" aria-label="Day activity">
      {workoutLinks.error && (
        <div role="alert">
          <p className="error">Could not load workout completion status.</p>
          <button
            className="button"
            disabled={workoutLinks.isFetching}
            onClick={() => void workoutLinks.refetch()}
          >
            Retry workout status
          </button>
        </div>
      )}
      {(happeningNow.length > 0 || next) && (
        <div className="day-at-a-glance">
          {happeningNow.map((entry) => (
            <p key={entry.key}>
              <strong>Now</strong> ·{" "}
              {entry.record?.kind === "block" ? "Planned: " : "Recorded: "}
              {entry.record?.item.title ?? entry.activity?.title}
            </p>
          ))}
          {next &&
            (next.activity ? (
              <ActivityLink
                next
                entry={next.activity}
                timezone={week.timezone}
                onOpen={onOpenActivity}
                key={next.key}
              />
            ) : (
              next.record && (
                <CalendarRecord
                  next
                  key={next.key}
                  record={next.record}
                  week={week}
                  onOpen={() => onOpen(next.record!, date)}
                />
              )
            ))}
        </div>
      )}
      {(anytime.length > 0 || datedTasks.length > 0) && (
        <>
          <h3>Any time</h3>
          <ol className="day-records">
            {datedTasks.map((entry) => (
              <li key={entry.source.type + entry.source.id}>
                <ActivityLink
                  entry={entry}
                  timezone={week.timezone}
                  onOpen={onOpenActivity}
                />
              </li>
            ))}
            {anytime.map((item) => (
              <li key={item.id}>
                <CalendarItemButton
                  item={item}
                  onOpen={() => onOpen({ kind: "item", item }, date)}
                />
              </li>
            ))}
          </ol>
        </>
      )}
      {groups.map(
        (group) =>
          group.entries.length > 0 && (
            <div key={group.title}>
              <h3>{group.title}</h3>
              <ol className="day-records">
                {group.entries.map((entry, index, entries) => {
                  const moment =
                    entry.activity?.kind === "moment" ? entry.activity : null;
                  const bucket = moment
                    ? moment.source.type +
                      Math.floor(Date.parse(moment.occurredAt) / 3600000)
                    : null;
                  const sameBucket = (candidate: typeof entry) =>
                    candidate.activity?.kind === "moment" &&
                    candidate.activity.source.type +
                      Math.floor(Date.parse(candidate.at) / 3600000) ===
                      bucket;
                  if (bucket && entries.slice(0, index).some(sameBucket))
                    return null;
                  const clustered = bucket ? entries.filter(sameBucket) : [];
                  return (
                    <li key={entry.key}>
                      {clustered.length > 1 ? (
                        <details className="moment-cluster">
                          <summary>
                            {clustered.length} {moment!.domain} moments ·{" "}
                            {formatTime(entry.at, week.timezone)}
                          </summary>
                          {clustered.map((child) => (
                            <ActivityLink
                              key={child.key}
                              entry={child.activity!}
                              onOpen={onOpenActivity}
                              timezone={week.timezone}
                            />
                          ))}
                        </details>
                      ) : entry.activity ? (
                        <ActivityLink
                          entry={entry.activity}
                          onOpen={onOpenActivity}
                          timezone={week.timezone}
                        />
                      ) : (
                        entry.record && (
                          <CalendarRecord
                            workoutCompleted={workoutFinished(entry)}
                            record={entry.record}
                            week={week}
                            onOpen={() => onOpen(entry.record!, date)}
                          />
                        )
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ),
      )}
      {!feed.length && !anytime.length && !datedTasks.length && (
        <Empty>{emptyMessage}</Empty>
      )}
      {activity.truncatedSources.map((source, index) => (
        <p className="notice" key={source.label + index}>
          Showing up to 200 records from {source.label} in this range.{" "}
          <CalendarSourceLink href={source.href}>
            Open full history
          </CalendarSourceLink>
        </p>
      ))}
    </section>
  );
}
