"use client";
import type { Task } from "@168hours/contracts";
import { localDate } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
import { formatDate, formatTime } from "@/lib/format";
import { useConfirm } from "@/components/ui/confirmation-provider";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { QueryClient } from "@tanstack/react-query";
import { Dialog } from "@/components/ui/dialog";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
const Context = createContext<
  (dirty: boolean, busy: boolean, editing?: boolean) => void
>(() => {});
export function useTaskForm(dirty: boolean, busy: boolean, editing = true) {
  const report = useContext(Context);
  useEffect(() => {
    report(dirty, busy, editing);
    return () => report(false, false);
  }, [dirty, busy, editing, report]);
}
export function TaskPageFormScope({
  children,
  onState,
}: {
  children: ReactNode;
  onState?: (state: {
    dirty: boolean;
    busy: boolean;
    editing: boolean;
  }) => void;
}) {
  const [form, setForm] = useState({
    dirty: false,
    busy: false,
    editing: false,
  });
  const [report] = useState(
    () =>
      (dirty: boolean, busy: boolean, editing = false) =>
        setForm({ dirty, busy, editing }),
  );
  useEffect(() => {
    onState?.(form);
    return () => onState?.({ dirty: false, busy: false, editing: false });
  }, [form, onState]);
  useUnsavedChanges(
    form.dirty || form.busy,
    "Your unsaved task changes will be discarded.",
    form.busy,
  );
  return <Context.Provider value={report}>{children}</Context.Provider>;
}
export function TaskDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const confirm = useConfirm();

  const [form, setForm] = useState({ dirty: false, busy: false });
  const [report] = useState(
    () => (dirty: boolean, busy: boolean) => setForm({ dirty, busy }),
  );
  useUnsavedChanges(
    form.dirty || form.busy,
    "Your unsaved task changes will be discarded.",
    form.busy,
  );
  return (
    <Dialog
      title={title}
      busy={form.busy}
      onClose={async () => {
        if (
          !form.busy &&
          (!form.dirty || (await confirm("Discard unsaved changes?")))
        )
          onClose();
      }}
    >
      <Context.Provider value={report}>{children}</Context.Provider>
    </Dialog>
  );
}
export async function invalidateTasks(cache: QueryClient) {
  await Promise.all(
    ["tasks", "week", "calendar-activity", "calendar-search", "dashboard"].map(
      (key) => cache.invalidateQueries({ queryKey: [key] }),
    ),
  );
}
export function FieldError({ message }: { message?: string }) {
  return message ? <span className="error text-small">{message}</span> : null;
}

export function TaskCompletion({
  task,
}: {
  task: Pick<Task, "completedAt" | "status">;
}) {
  const {
    preferences: { timezone },
  } = useMe();
  if (!task.completedAt) return null;
  return (
    <span className="task-completion-stamp">
      <span>{task.status === "skipped" ? "Skipped" : "Completed"}</span>
      <time dateTime={task.completedAt}>
        <span>{formatDate(localDate(task.completedAt, timezone))} ·</span>
        <span>{formatTime(task.completedAt, timezone)}</span>
      </time>
    </span>
  );
}
