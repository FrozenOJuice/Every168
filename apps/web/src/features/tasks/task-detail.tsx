"use client";
import { useConfirm } from "@/components/ui/confirmation-provider";

import Link from "next/link";
import { localDate } from "@168hours/domain-utils";
import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { taskInput } from "@168hours/contracts";
import {
  Check,
  Circle,
  MoreHorizontal,
  Pencil,
  CalendarPlus,
  Clock3,
} from "lucide-react";
import {
  ContextMenu,
  type ContextMenuAction,
} from "@/components/ui/context-menu";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { TaskCompletion, useTaskForm } from "./tasks-shared";
import type {
  TaskDetail as Detail,
  TaskStateInput,
  TaskTime,
  Task,
} from "@168hours/contracts";
import { api } from "@/lib/api";
import { useMe } from "@/features/identity/me";
import { Empty, Loading, ErrorState } from "@/components/ui/feedback";
import { useCommand, CommandError } from "@/lib/use-command";
import { formatDate, formatTime } from "@/lib/format";
import { TaskEditor } from "./task-editor";
import { TaskTimeForm } from "./task-time-form";
export function TaskDetail({
  id,
  date,
  onChanged,
  onClose,
  inline = false,
  showHeading = false,
}: {
  inline?: boolean;
  showHeading?: boolean;
  id: string;
  date: string;
  onChanged: () => void | Promise<unknown>;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["tasks", "detail", id],
    queryFn: () => api.getTask(id),
  });
  if (query.isPending) return <Loading />;
  if (query.error && !query.data)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  return (
    <>
      {query.error && (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      )}
      <Contents
        key={id}
        data={query.data!}
        inline={inline}
        showHeading={showHeading}
        date={date}
        onChanged={onChanged}
        onClose={onClose}
      />
    </>
  );
}
type Action =
  | { type: "state"; input: TaskStateInput }
  | { type: "duplicate" }
  | { type: "subtask"; id: string; completed: boolean }
  | { type: "delete" }
  | { type: "unschedule"; id: string; version: number }
  | { type: "deleteTime"; id: string; version: number };
function Contents({
  data,
  date,
  onChanged,
  onClose,
  inline,
  showHeading,
}: {
  inline: boolean;
  showHeading: boolean;
  data: Detail;
  date: string;
  onChanged: () => void | Promise<unknown>;
  onClose: () => void;
}) {
  const confirm = useConfirm();

  const { task, times, schedules } = data;
  const [editing, setEditing] = useState<Task | null>(null);
  const [formTask, setFormTask] = useState<Task | null>(null);
  const [form, setForm] = useState<"schedule" | "time" | null>(null);
  const [editTime, setEditTime] = useState<TaskTime>();
  const {
    preferences: { timezone },
  } = useMe();
  const command = useCommand({
    mutationFn: async (
      { action, snapshot: task }: { action: Action; snapshot: Task },
      key: string,
    ) => {
      if (action.type === "subtask")
        return api.saveTask(
          task.id,
          taskInput.parse({
            ...Object.fromEntries(
              Object.keys(taskInput.shape).map((key) => [
                key,
                task[key as keyof typeof task],
              ]),
            ),
            subtasks: task.subtasks.map((s) =>
              s.id === action.id ? { ...s, completed: action.completed } : s,
            ),
          }),
          task.version,
          key,
        );
      if (action.type === "state")
        return api.changeTask(task.id, action.input, task.version, key);
      if (action.type === "duplicate")
        return api.duplicateTask(task.id, task.version, key);
      if (action.type === "delete")
        return api.deleteTask(task.id, task.version, key);
      if (action.type === "unschedule")
        return api.unscheduleTask(action.id, action.version, key);
      return api.deleteTaskTime(action.id, action.version, key);
    },
    onSuccess: async () => {
      await onChanged();
      if (commandAction === "delete") onClose();
    },
  });
  const [commandAction, setCommandAction] = useState("");
  const act = (action: Action) => {
    setCommandAction(action.type);
    command.mutate({ action, snapshot: task });
  };
  if (editing)
    return (
      <div className="task-inline-editor">
        <TaskEditor
          task={editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            await onChanged();
            setEditing(null);
          }}
        />
      </div>
    );
  if (form)
    return (
      <TaskTimeForm
        task={formTask ?? task}
        kind={form}
        time={editTime}
        date={date}
        onSaved={async () => {
          await onChanged();
          setForm(null);
          setEditTime(undefined);
        }}
        onCancel={() => {
          setForm(null);
          setEditTime(undefined);
        }}
      />
    );
  return (
    <div className="stack task-details">
      <TaskActionGuard busy={command.isPending} />
      {(!inline || showHeading) && (
        <div className="task-detail-heading">
          <div className="tasks-row-title">
            <h2>{task.title}</h2>
            <TaskCompletion task={task} />
          </div>
          <p className="muted">
            {
              {
                todo: "To do",
                in_progress: "In progress",
                done: "Completed",
                skipped: "Skipped",
              }[task.status]
            }{" "}
            {task.archived ? "· Archived" : ""}
          </p>
        </div>
      )}
      <fieldset
        disabled={command.isPending}
        className={inline ? "task-inline-actions" : "task-actions"}
      >
        {(!inline || showHeading) && (
          <button
            className="button primary"
            onClick={() =>
              act({
                type: "state",
                input: {
                  status:
                    task.status === "done" || task.status === "skipped"
                      ? "todo"
                      : "done",
                },
              })
            }
          >
            {task.status === "done" || task.status === "skipped"
              ? "Reopen task"
              : "Complete task"}
          </button>
        )}
        <button
          className="button"
          aria-label="Edit task"
          onClick={() => setEditing(task)}
        >
          <Pencil size={18} aria-hidden="true" />
          <span>{inline ? "Edit" : "Edit task"}</span>
        </button>
        {inline && (
          <>
            <button
              className="button"
              aria-label="Schedule work"
              disabled={task.archived}
              onClick={() => {
                setFormTask(task);
                setForm("schedule");
              }}
            >
              <CalendarPlus size={18} aria-hidden="true" />
              <span>Schedule</span>
            </button>
            <button
              className="button"
              aria-label="Log actual time"
              onClick={() => {
                setFormTask(task);
                setEditTime(undefined);
                setForm("time");
              }}
            >
              <Clock3 size={18} aria-hidden="true" />
              <span>Log time</span>
            </button>
          </>
        )}
        <TaskActions
          disabled={command.isPending}
          actions={[
            ...(task.status === "todo"
              ? [
                  {
                    label: "Mark in progress",
                    run: () =>
                      act({ type: "state", input: { status: "in_progress" } }),
                  },
                ]
              : []),
            ...(task.status === "in_progress"
              ? [
                  {
                    label: "Mark to do",
                    run: () =>
                      act({ type: "state", input: { status: "todo" } }),
                  },
                ]
              : []),
            ...(task.repeat && !task.advanced
              ? [
                  {
                    label: "Skip occurrence",
                    run: async () => {
                      if (
                        await confirm(
                          "Skip this occurrence and create the next?",
                        )
                      )
                        act({ type: "state", input: { status: "skipped" } });
                    },
                  },
                ]
              : []),
            { label: "Duplicate task", run: () => act({ type: "duplicate" }) },
            {
              label: task.archived ? "Restore task" : "Archive task",
              run: () =>
                act({ type: "state", input: { archived: !task.archived } }),
            },
            {
              label: "Delete task",
              destructive: true,
              run: async () => {
                if (
                  await confirm(
                    "Delete this task, its scheduled blocks and its recorded time? Repeating tasks will not advance from a deleted occurrence.",
                  )
                )
                  act({ type: "delete" });
              },
            },
          ]}
        />
      </fieldset>
      <CommandError command={command} />
      {task.notes && <p className="task-notes">{task.notes}</p>}
      <dl className="task-metadata">
        {(!inline || showHeading) && task.dueDate && (
          <div>
            <dt>Due</dt>
            <dd>{formatDate(task.dueDate)}</dd>
          </div>
        )}
        {(!inline || showHeading) && task.plannedDate && (
          <div>
            <dt>Planned day</dt>
            <dd>{formatDate(task.plannedDate)}</dd>
          </div>
        )}
        {(!inline || showHeading) && task.priority !== "none" && (
          <div>
            <dt>Priority</dt>
            <dd>{task.priority[0]!.toUpperCase() + task.priority.slice(1)}</dd>
          </div>
        )}
        {(!inline || showHeading) && task.tags.length > 0 && (
          <div>
            <dt>Tags</dt>
            <dd>{task.tags.join(", ")}</dd>
          </div>
        )}
        {(!inline || showHeading) && task.repeat && (
          <div>
            <dt>Repeat</dt>
            <dd>
              {task.repeat.frequency[0]!.toUpperCase() +
                task.repeat.frequency.slice(1)}
              {task.repeat.until ? ` through ${task.repeat.until}` : ""}
            </dd>
          </div>
        )}
      </dl>
      {task.subtasks.length > 0 && (
        <section>
          <h3>Subtasks</h3>
          <ul className="task-checklist">
            {task.subtasks.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="task-checklist-toggle"
                  aria-pressed={s.completed}
                  disabled={command.isPending}
                  onClick={() =>
                    act({ type: "subtask", id: s.id, completed: !s.completed })
                  }
                >
                  {s.completed ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <Circle size={18} aria-hidden="true" />
                  )}
                  <span>{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(!inline || schedules.length > 0) && (
        <section className="stack">
          <div className="row between">
            <h3>Scheduled work</h3>
            {!inline && (
              <button
                disabled={command.isPending || task.archived}
                className="button"
                onClick={() => {
                  setFormTask(task);
                  setForm("schedule");
                }}
              >
                <CalendarPlus size={18} aria-hidden="true" />
                Schedule work
              </button>
            )}
          </div>
          {schedules.length === 0 ? (
            <Empty>No time reserved yet.</Empty>
          ) : (
            schedules.map((s) => (
              <div key={s.id} className="task-time-row">
                <Link
                  href={`/?date=${localDate(s.startsAt, timezone)}&view=day`}
                >
                  {formatDate(localDate(s.startsAt, timezone))} ·{" "}
                  {formatTime(s.startsAt, timezone)} –{" "}
                  {formatTime(s.endsAt, timezone)}
                </Link>
                <small>{s.title}</small>
                <button
                  disabled={command.isPending}
                  className="button"
                  onClick={async () => {
                    if (
                      await confirm(
                        "Remove this scheduled work block? The task will stay.",
                      )
                    )
                      act({ type: "unschedule", id: s.id, version: s.version });
                  }}
                >
                  Remove scheduled block
                </button>
              </div>
            ))
          )}
        </section>
      )}
      {(!inline || times.length > 0) && (
        <section className="stack">
          <div className="row between">
            <h3>Actual time</h3>
            {!inline && (
              <button
                disabled={command.isPending}
                className="button"
                onClick={() => {
                  setFormTask(task);
                  setEditTime(undefined);
                  setForm("time");
                }}
              >
                <Clock3 size={18} aria-hidden="true" />
                Log actual time
              </button>
            )}
          </div>
          {times.length === 0 ? (
            <Empty>No actual time recorded.</Empty>
          ) : (
            times.map((t) => (
              <div key={t.id} className="task-time-row">
                <strong>
                  {formatDate(localDate(t.startsAt, timezone))} ·{" "}
                  {formatTime(t.startsAt, timezone)} –{" "}
                  {formatTime(t.endsAt, timezone)}
                </strong>
                <span>
                  {Math.round(
                    (Date.parse(t.endsAt) - Date.parse(t.startsAt)) / 60000,
                  )}{" "}
                  minutes{t.notes ? ` · ${t.notes}` : ""}
                </span>
                <div className="row">
                  <button
                    disabled={command.isPending}
                    className="button"
                    onClick={() => {
                      setFormTask(task);
                      setEditTime(t);
                      setForm("time");
                    }}
                  >
                    Correct time
                  </button>
                  <button
                    disabled={command.isPending}
                    className="button danger"
                    onClick={async () => {
                      if (await confirm("Delete this actual time record?"))
                        act({
                          type: "deleteTime",
                          id: t.id,
                          version: t.version,
                        });
                    }}
                  >
                    Delete time
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

function TaskActionGuard({ busy }: { busy: boolean }) {
  useTaskForm(false, busy, false);
  return null;
}
function TaskActions({
  actions,
  disabled,
}: {
  actions: ContextMenuAction[];
  disabled: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <>
      <TooltipButton
        type="button"
        className="icon-button"
        aria-label="Task actions"
        tooltip="Task actions"
        aria-haspopup="menu"
        aria-expanded={!!anchor && !disabled}
        disabled={disabled}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </TooltipButton>
      {anchor && !disabled && (
        <ContextMenu
          label="Task actions"
          anchor={anchor}
          x={anchor.getBoundingClientRect().left}
          y={anchor.getBoundingClientRect().bottom + 4}
          actions={actions}
          onClose={close}
          anchorToggles
        />
      )}
    </>
  );
}
