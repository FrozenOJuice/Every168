"use client";
import { ArrowUp, X, Plus } from "lucide-react";
import { ChoiceSelect } from "@/components/ui/choice-select";
import { NotesEditor } from "@/components/ui/notes-editor";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { taskInput, type Task, type TaskInput } from "@168hours/contracts";
import { api } from "@/lib/api";
import { useCommand, CommandError } from "@/lib/use-command";
import { useTaskForm, FieldError } from "./tasks-shared";
export function TaskEditor({
  task,
  initial,
  onSaved,
  onCancel,
}: {
  task?: Task;
  initial?: Partial<TaskInput>;
  onCancel: () => void;
  onSaved: (task: Task) => void;
}) {
  const confirm = useConfirm();
  const [v, setV] = useState<TaskInput>(() => ({
    ...taskInput.parse(
      Object.fromEntries(
        Object.keys(taskInput.shape).map((key) => [
          key,
          task?.[key as keyof TaskInput] ??
            initial?.[key as keyof TaskInput] ??
            (key === "title" ? "New task" : undefined),
        ]),
      ),
    ),
    title: task?.title ?? initial?.title ?? "",
  }));
  const [baseline] = useState(() => JSON.stringify(v));
  const [tags, setTags] = useState(v.tags.join(", "));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notesOpen, setNotesOpen] = useState(!!v.notes);
  const [future, setFuture] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const projects = useInfiniteQuery({
    queryKey: ["tasks", "projects"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.getTaskProjects(pageParam),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const options = projects.data?.pages.flatMap((p) => p.items) ?? [];
  const save = useCommand({
    mutationFn: (value: TaskInput, key: string) =>
      task
        ? api.saveTask(task.id, value, task.version, key, future)
        : api.createTask(value, key),
    onSuccess: onSaved,
  });
  const dirty = JSON.stringify(v) !== baseline || tags !== v.tags.join(", ");
  useTaskForm(dirty, save.isPending);
  const patch = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) =>
    setV((old) => ({ ...old, [key]: value }));
  const sections = options.find((p) => p.id === v.projectId)?.sections ?? [];
  return (
    <form
      autoComplete="off"
      ref={form}
      className="stack task-form"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = taskInput.safeParse({
          ...v,
          tags: tags
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        });
        if (!parsed.success) {
          const next = Object.fromEntries(
            parsed.error.issues.map((issue) => [
              issue.path.join("."),
              issue.message,
            ]),
          );
          setErrors(next);
          requestAnimationFrame(() =>
            form.current
              ?.querySelector<HTMLElement>("[aria-invalid=true]")
              ?.focus(),
          );
          return;
        }
        setErrors({});
        save.mutate(parsed.data);
      }}
    >
      <fieldset disabled={save.isPending} className="stack">
        <label>
          Task title
          <input
            autoFocus
            name="title"
            aria-label="Task title"
            aria-describedby={errors.title ? "task-title-error" : undefined}
            value={v.title}
            maxLength={160}
            aria-invalid={!!errors.title}
            onChange={(e) => patch("title", e.target.value)}
          />
          <span id="task-title-error">
            <FieldError message={errors.title} />
          </span>
        </label>
        <section className="task-form-section">
          <h3>Schedule</h3>
          <div className="task-form-pair">
            <label>
              Due date
              <input
                type="date"
                aria-label="Due date"
                value={v.dueDate ?? ""}
                onChange={(e) => patch("dueDate", e.target.value || null)}
              />
            </label>
            <label>
              Planned day
              <input
                type="date"
                aria-label="Planned day"
                value={v.plannedDate ?? ""}
                onChange={(e) => patch("plannedDate", e.target.value || null)}
              />
            </label>
          </div>
          <div className="task-form-pair">
            <label>
              Priority
              <ChoiceSelect
                label="Priority"
                value={v.priority}
                disabled={save.isPending}
                options={(["none", "low", "medium", "high"] as const).map(
                  (value) => ({
                    value,
                    label: value[0]!.toUpperCase() + value.slice(1),
                  }),
                )}
                onChange={(value) => patch("priority", value)}
              />
            </label>
            <label>
              Repeat
              <ChoiceSelect
                label="Repeat"
                value={v.repeat?.frequency ?? "none"}
                disabled={!!task?.advanced || save.isPending}
                options={(["none", "daily", "weekly", "monthly"] as const).map(
                  (value) => ({
                    value,
                    label:
                      value === "none"
                        ? "Does not repeat"
                        : value[0]!.toUpperCase() + value.slice(1),
                  }),
                )}
                onChange={(value) => {
                  patch(
                    "repeat",
                    value === "none"
                      ? null
                      : { frequency: value, until: v.repeat?.until ?? null },
                  );
                  if (task?.recurrenceKey) setFuture(true);
                }}
              />
            </label>
            {v.repeat && (
              <label>
                Repeat through (optional)
                <input
                  type="date"
                  disabled={!!task?.advanced}
                  value={v.repeat.until ?? ""}
                  onChange={(e) => {
                    patch("repeat", {
                      ...v.repeat!,
                      until: e.target.value || null,
                    });
                    if (task?.recurrenceKey) setFuture(true);
                  }}
                />
              </label>
            )}
          </div>
          {task?.recurrenceKey && !task.advanced && (
            <label className="task-check">
              <input
                type="checkbox"
                checked={future}
                onChange={(e) => setFuture(e.target.checked)}
              />
              Apply changes to future occurrences; keep completed history
            </label>
          )}
        </section>
        <section className="task-form-section">
          <h3>Organization</h3>
          <div className="task-form-pair">
            <label>
              Project
              <ChoiceSelect
                label="Project"
                value={v.projectId ?? ""}
                disabled={save.isPending}
                options={[
                  { value: "", label: "Standalone task" },
                  ...options
                    .filter(
                      (p) => p.status === "active" || p.id === v.projectId,
                    )
                    .map((p) => ({ value: p.id, label: p.name })),
                ]}
                onChange={(value) =>
                  setV((old) => ({
                    ...old,
                    projectId: value || null,
                    sectionId: null,
                    inbox: false,
                  }))
                }
              />
            </label>
            {!!v.projectId && (
              <label>
                Section
                <ChoiceSelect
                  label="Section"
                  value={v.sectionId ?? ""}
                  disabled={save.isPending}
                  options={[
                    { value: "", label: "No section" },
                    ...sections.map((section) => ({
                      value: section.id,
                      label: section.title,
                    })),
                  ]}
                  onChange={(value) => patch("sectionId", value || null)}
                />
              </label>
            )}
          </div>
          {projects.error && (
            <p role="alert" className="error">
              Could not load projects.{" "}
              <button
                type="button"
                className="button"
                onClick={() => void projects.refetch()}
              >
                Retry projects
              </button>
            </p>
          )}
          {projects.hasNextPage && (
            <button
              type="button"
              className="button"
              onClick={() => void projects.fetchNextPage()}
            >
              Load more projects
            </button>
          )}
          <label>
            Tags
            <input
              aria-label="Tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
            <small>Separate tags with commas.</small>
            <FieldError message={errors.tags} />
          </label>
          <label className="task-check">
            <input
              type="checkbox"
              checked={v.inbox}
              onChange={(e) => patch("inbox", e.target.checked)}
            />
            Keep in Inbox for review
          </label>
        </section>
        <section className="stack" aria-label="Subtasks">
          <div className="row between">
            <h3>Subtasks</h3>
            <button
              type="button"
              className="button"
              disabled={v.subtasks.length >= 100}
              onClick={() =>
                patch("subtasks", [
                  ...v.subtasks,
                  { id: crypto.randomUUID(), title: "", completed: false },
                ])
              }
            >
              <Plus size={18} aria-hidden="true" />
              Add subtask
            </button>
          </div>
          {v.subtasks.map((s, i) => (
            <div key={s.id} className="task-subtask">
              <input
                type="checkbox"
                aria-label={`Complete subtask ${i + 1}`}
                checked={s.completed}
                onChange={(e) =>
                  patch(
                    "subtasks",
                    v.subtasks.map((x) =>
                      x.id === s.id ? { ...x, completed: e.target.checked } : x,
                    ),
                  )
                }
              />
              <label className="sr-only" htmlFor={s.id}>
                Subtask {i + 1}
              </label>
              <input
                id={s.id}
                value={s.title}
                maxLength={160}
                aria-invalid={!!errors[`subtasks.${i}.title`]}
                onChange={(e) =>
                  patch(
                    "subtasks",
                    v.subtasks.map((x) =>
                      x.id === s.id ? { ...x, title: e.target.value } : x,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Move subtask ${i + 1} up`}
                disabled={i === 0}
                onClick={() => {
                  const a = [...v.subtasks];
                  [a[i - 1], a[i]] = [a[i]!, a[i - 1]!];
                  patch("subtasks", a);
                }}
              >
                <ArrowUp size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove subtask ${i + 1}`}
                onClick={() =>
                  patch(
                    "subtasks",
                    v.subtasks.filter((x) => x.id !== s.id),
                  )
                }
              >
                <X size={18} aria-hidden="true" />
              </button>
              <FieldError message={errors[`subtasks.${i}.title`]} />
            </div>
          ))}
        </section>
        <NotesEditor
          label="Task notes"
          value={v.notes}
          onChange={(value) => patch("notes", value)}
          open={notesOpen}
          onOpenChange={setNotesOpen}
          disabled={save.isPending}
        />
        <div className="editor-actions">
          <button
            type="button"
            className="button"
            onClick={async () => {
              if (!dirty || (await confirm("Discard unsaved changes?")))
                onCancel();
            }}
          >
            Cancel
          </button>
          <button className="button primary" type="submit">
            {save.isPending
              ? "Saving…"
              : future
                ? "Save future occurrences"
                : task
                  ? "Save task"
                  : "Create task"}
          </button>
        </div>
      </fieldset>
      <CommandError command={save} />
    </form>
  );
}
