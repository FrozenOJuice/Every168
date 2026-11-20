"use client";
import { useConfirm } from "@/components/ui/confirmation-provider";

import { useRef, useState } from "react";
import { EditorBack, EditorHeading } from "@/components/ui/editor-heading";
import {
  instantToLocalInput,
  localInputToInstant,
} from "@168hours/domain-utils";
import {
  taskTimeInput,
  type Task,
  type TaskTime,
  type TaskTimeInput,
} from "@168hours/contracts";
import { useMe } from "@/features/identity/me";
import { api } from "@/lib/api";
import { useCommand, CommandError } from "@/lib/use-command";
import { CalendarDateControl } from "@/features/planning/calendar-form-fields";
import { NotesEditor } from "@/components/ui/notes-editor";
import { useTaskForm } from "./tasks-shared";
export function TaskTimeForm({
  task,
  kind,
  time,
  date,
  onSaved,
  onCancel,
}: {
  task: Task;
  kind: "schedule" | "time";
  time?: TaskTime;
  date: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const confirm = useConfirm();

  const {
    preferences: { timezone },
  } = useMe();
  const [start, setStart] = useState(
      time ? instantToLocalInput(time.startsAt, timezone) : date + "T09:00",
    ),
    [end, setEnd] = useState(
      time ? instantToLocalInput(time.endsAt, timezone) : date + "T10:00",
    ),
    [notes, setNotes] = useState(time?.notes ?? ""),
    [errors, setErrors] = useState<Record<string, string>>({});
  const formElement = useRef<HTMLFormElement | null>(null);
  const startButton = useRef<HTMLButtonElement | null>(null);
  const endButton = useRef<HTMLButtonElement | null>(null);
  const [notesOpen, setNotesOpen] = useState(!!time?.notes);
  const [baseline] = useState(() => JSON.stringify({ start, end, notes }));
  const save = useCommand({
    mutationFn: (v: TaskTimeInput, key: string) =>
      kind === "schedule"
        ? api.scheduleTask(task.id, v, task.version, key)
        : time
          ? api.saveTaskTime(time.id, v, time.version, key)
          : api.logTaskTime(task.id, v, task.version, key),
    onSuccess: onSaved,
  });
  useTaskForm(
    JSON.stringify({ start, end, notes }) !== baseline,
    save.isPending,
  );
  function instant(value: string, edge: "start" | "end") {
    const original = edge === "start" ? time?.startsAt : time?.endsAt;
    return original && value === instantToLocalInput(original, timezone)
      ? original
      : localInputToInstant(value, timezone);
  }
  let minutes: number | null = null;
  try {
    const a = instant(start, "start"),
      b = instant(end, "end");
    if (a && b && Date.parse(b) > Date.parse(a))
      minutes = Math.round((Date.parse(b) - Date.parse(a)) / 60000);
  } catch {
    /* Invalid local times are identified beside their fields on submit. */
  }
  async function cancel() {
    if (save.isPending) return;
    if (
      JSON.stringify({ start, end, notes }) === baseline ||
      (await confirm("Discard these time changes?"))
    )
      onCancel();
  }
  const title =
    kind === "schedule"
      ? "Schedule work"
      : time
        ? "Correct recorded time"
        : "Log actual time";
  return (
    <form
      autoComplete="off"
      ref={formElement}
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        let a: string | null = null,
          b: string | null = null;
        try {
          a = instant(start, "start");
        } catch {
          /* Handled below. */
        }
        try {
          b = instant(end, "end");
        } catch {
          /* Handled below. */
        }
        if (!a) next.start = "Choose a valid, unambiguous start time.";
        if (!b) next.end = "Choose a valid, unambiguous end time.";
        if (a && b && Date.parse(b) <= Date.parse(a))
          next.end = "End must be after start.";
        const result = taskTimeInput.safeParse({
          startsAt: a,
          endsAt: b,
          notes: notes || null,
        });
        if (!result.success && !Object.keys(next).length)
          for (const issue of result.error.issues)
            next[
              issue.path[0] === "startsAt"
                ? "start"
                : issue.path[0] === "endsAt"
                  ? "end"
                  : "notes"
            ] = issue.message;
        setErrors(next);
        if (Object.keys(next).length) {
          if (next.start) startButton.current?.focus();
          else if (next.end) endButton.current?.focus();
          else if (next.notes) {
            setNotesOpen(true);
            requestAnimationFrame(() =>
              formElement.current?.querySelector("textarea")?.focus(),
            );
          }
          return;
        }
        if (result.success) save.mutate(result.data);
      }}
    >
      <EditorHeading
        title={title}
        level={3}
        back={
          <EditorBack
            label="Back to task"
            onClick={() => void cancel()}
            disabled={save.isPending}
          />
        }
      >
        {minutes !== null && (
          <output aria-label="Duration" className="task-time-heading-summary">
            {minutes} min
          </output>
        )}
      </EditorHeading>
      <fieldset disabled={save.isPending} className="stack">
        <div className="task-time-fields">
          <CalendarDateControl
            label="Start"
            timezone={timezone}
            value={start}
            fallbackDate={date}
            timed
            disabled={save.isPending}
            error={errors.start}
            buttonRef={(node) => {
              startButton.current = node;
            }}
            onChange={(value) => {
              setStart(value);
              setErrors({});
            }}
          />
          <CalendarDateControl
            label="End"
            timezone={timezone}
            value={end}
            fallbackDate={date}
            timed
            disabled={save.isPending}
            error={errors.end}
            buttonRef={(node) => {
              endButton.current = node;
            }}
            onChange={(value) => {
              setEnd(value);
              setErrors({});
            }}
          />
        </div>
        <NotesEditor
          label="Time notes"
          error={errors.notes}
          value={notes}
          onChange={(value) => setNotes(value ?? "")}
          open={notesOpen}
          onOpenChange={setNotesOpen}
          disabled={save.isPending}
        />
        <div className="editor-actions">
          <button
            type="button"
            className="button"
            onClick={() => void cancel()}
          >
            Cancel
          </button>
          <button type="submit" className="button primary">
            {save.isPending
              ? "Saving…"
              : kind === "schedule"
                ? "Schedule work"
                : time
                  ? "Save correction"
                  : "Save actual time"}
          </button>
        </div>
      </fieldset>
      <CommandError command={save} />
    </form>
  );
}
