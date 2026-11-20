"use client";
import { Trash2, Plus } from "lucide-react";
import { ChoiceSelect } from "@/components/ui/choice-select";
import { NotesEditor } from "@/components/ui/notes-editor";
import { Disclosure } from "@/components/ui/disclosure";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useReorderList } from "@/components/ui/reorder-list";
import { CalendarDateControl } from "@/features/planning/calendar-form-fields";
import { useDomainDay } from "@/features/workspace/domain-day-context";
import { useMe } from "@/features/identity/me";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { useId, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  taskInput,
  type Task,
  type TaskInput,
  type Project,
} from "@168hours/contracts";
import { api } from "@/lib/api";
import { useCommand, CommandError } from "@/lib/use-command";
import { EditorHeading, EditorBack } from "@/components/ui/editor-heading";
import { useScrollbarInset } from "@/lib/use-scrollbar-inset";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { useTaskForm, FieldError } from "./tasks-shared";
export function TaskEditor({
  task,
  initial,
  onSaved,
  onCancel,
  back,
  initialProject,
}: {
  back?: { href: string; label: string };
  initialProject?: Omit<Project, "taskCount" | "completedCount">;
  task?: Task;
  initial?: Partial<TaskInput>;
  onCancel: () => void;
  onSaved: (task: Task) => void;
}) {
  const confirm = useConfirm();
  const id = useId();
  const { date } = useDomainDay();
  const {
    preferences: { timezone },
  } = useMe();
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
  const [moreOpen, setMoreOpen] = useState(
    !!v.plannedDate || v.priority !== "none" || v.tags.length > 0,
  );
  const [tags, setTags] = useState(v.tags.join(", "));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const tagError =
    errors.tags ??
    Object.entries(errors).find(([key]) => key.startsWith("tags."))?.[1];
  const [notesOpen, setNotesOpen] = useState(!!v.notes);
  const [future, setFuture] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const scrollRef = useScrollbarInset<HTMLDivElement>();
  const projects = useInfiniteQuery({
    queryKey: ["tasks", "projects"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.getTaskProjects(pageParam),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const loadedProjects = projects.data?.pages.flatMap((p) => p.items) ?? [];
  const options =
    initialProject && !loadedProjects.some((p) => p.id === initialProject.id)
      ? [initialProject, ...loadedProjects]
      : loadedProjects;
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
  const {
    root: subtaskRoot,
    feedback: subtaskFeedback,
    rowProps: subtaskRowProps,
    handle: subtaskHandle,
  } = useReorderList<TaskInput["subtasks"][number], HTMLOListElement>(
    v.subtasks,
    (items) => patch("subtasks", items),
    save.isPending,
  );
  function addSubtask() {
    const key = crypto.randomUUID();
    patch("subtasks", [
      ...v.subtasks,
      { id: key, title: "", completed: false },
    ]);
    requestAnimationFrame(() => document.getElementById(key)?.focus());
  }
  async function cancel() {
    if (save.isPending) return;
    const accepted = back
      ? await canNavigateAway()
      : !dirty || (await confirm("Discard unsaved changes?"));
    if (accepted) onCancel();
  }
  return (
    <form
      autoComplete="off"
      ref={form}
      className={back ? "task-form creator-form" : "stack task-form"}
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
          if (
            Object.keys(next).some(
              (key) =>
                key.startsWith("tags") ||
                key === "priority" ||
                key === "plannedDate",
            )
          )
            setMoreOpen(true);
          requestAnimationFrame(() =>
            form.current
              ?.querySelector<HTMLElement>(
                "[aria-invalid=true], [data-invalid=true]",
              )
              ?.focus(),
          );
          return;
        }
        setErrors({});
        save.mutate(parsed.data);
      }}
    >
      {back && (
        <EditorHeading
          title="Create task"
          back={
            <EditorBack
              label={back.label}
              href={back.href}
              disabled={save.isPending}
            />
          }
        />
      )}
      {!back && task && (
        <EditorHeading
          title="Edit task"
          level={3}
          back={
            <EditorBack
              label="Back to task"
              onClick={() => void cancel()}
              disabled={save.isPending}
            />
          }
        />
      )}
      <div
        ref={back ? scrollRef : undefined}
        tabIndex={back ? 0 : undefined}
        role={back ? "group" : undefined}
        aria-label={back ? "Task fields" : undefined}
        className={back ? "creator-form-body" : undefined}
      >
        <fieldset disabled={save.isPending} className="form-stack">
          <div className="field">
            <label htmlFor={`${id}-name`}>Task name</label>
            <input
              id={`${id}-name`}
              autoFocus
              name="title"
              aria-label="Task name"
              aria-describedby={errors.title ? `${id}-name-error` : undefined}
              value={v.title}
              maxLength={160}
              aria-invalid={!!errors.title}
              onChange={(e) => patch("title", e.target.value)}
            />
            {errors.title && (
              <span id={`${id}-name-error`} role="alert">
                <FieldError message={errors.title} />
              </span>
            )}
          </div>
          <section
            className="task-form-section"
            aria-label="Dates and repetition"
          >
            <div className="form-grid">
              <CalendarDateControl
                label="Due date"
                timezone={timezone}
                value={v.dueDate ?? ""}
                fallbackDate={date}
                optional
                disabled={save.isPending}
                error={errors.dueDate}
                onChange={(value) => patch("dueDate", value || null)}
              />
              <div className="field">
                <label htmlFor={`${id}-repeat`}>Repeat</label>
                <ChoiceSelect
                  id={`${id}-repeat`}
                  label="Repeat"
                  value={v.repeat?.frequency ?? "none"}
                  disabled={!!task?.advanced || save.isPending}
                  options={(
                    ["none", "daily", "weekly", "monthly"] as const
                  ).map((value) => ({
                    value,
                    label:
                      value === "none"
                        ? "Does not repeat"
                        : value[0]!.toUpperCase() + value.slice(1),
                  }))}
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
              </div>
              {v.repeat && (
                <CalendarDateControl
                  label="Repeat through"
                  timezone={timezone}
                  value={v.repeat.until ?? ""}
                  fallbackDate={v.dueDate ?? v.plannedDate ?? date}
                  optional
                  disabled={!!task?.advanced || save.isPending}
                  error={errors["repeat.until"]}
                  onChange={(value) => {
                    patch("repeat", { ...v.repeat!, until: value || null });
                    if (task?.recurrenceKey) setFuture(true);
                  }}
                />
              )}
            </div>
            {task?.recurrenceKey && !task.advanced && (
              <div className="field">
                <label htmlFor={`${id}-scope`}>Apply changes to</label>
                <ChoiceSelect
                  id={`${id}-scope`}
                  label="Apply changes to"
                  value={future ? "future" : "current"}
                  disabled={save.isPending}
                  options={[
                    { value: "current", label: "Only this task" },
                    { value: "future", label: "This and future tasks" },
                  ]}
                  onChange={(value) => setFuture(value === "future")}
                />
              </div>
            )}
          </section>
          {(options.length > 0 || v.projectId || projects.error) && (
            <section
              className="task-form-section"
              aria-label="Project assignment"
            >
              <div className="form-grid">
                <div className="field">
                  <label htmlFor={`${id}-project`}>Project</label>
                  <ChoiceSelect
                    id={`${id}-project`}
                    label="Project"
                    value={v.projectId ?? ""}
                    disabled={save.isPending}
                    options={[
                      { value: "", label: "No project" },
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
                      }))
                    }
                  />
                </div>
                {!!v.projectId && sections.length > 0 && (
                  <div className="field">
                    <label htmlFor={`${id}-section`}>Section</label>
                    <ChoiceSelect
                      id={`${id}-section`}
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
                  </div>
                )}
              </div>
              {projects.error && (
                <div role="alert" className="error">
                  Could not load projects.
                  <button
                    type="button"
                    className="button"
                    disabled={projects.isFetching}
                    onClick={() => void projects.refetch()}
                  >
                    Retry projects
                  </button>
                </div>
              )}
              {projects.hasNextPage && (
                <button
                  type="button"
                  className="button"
                  disabled={projects.isFetchingNextPage}
                  onClick={() => void projects.fetchNextPage()}
                >
                  Load more projects
                </button>
              )}
            </section>
          )}
          <section className="task-form-section" aria-label="Subtasks">
            <div className="row between">
              <h3>Subtasks</h3>
              <button
                type="button"
                className="button"
                disabled={v.subtasks.length >= 100}
                onClick={addSubtask}
              >
                <Plus size={18} aria-hidden="true" /> Add subtask
              </button>
            </div>
            {subtaskFeedback}
            {v.subtasks.length > 0 && (
              <ol ref={subtaskRoot} className="task-subtask-list">
                {v.subtasks.map((s, i) => {
                  const row = subtaskRowProps(i);
                  return (
                    <li
                      key={s.id}
                      {...row}
                      className={`task-subtask ${row.className ?? ""}`}
                      data-checkable={!!task || undefined}
                    >
                      {subtaskHandle(i, `subtask ${i + 1}`)}
                      {task && (
                        <input
                          type="checkbox"
                          aria-label={`Complete subtask ${i + 1}`}
                          checked={s.completed}
                          onChange={(e) =>
                            patch(
                              "subtasks",
                              v.subtasks.map((x) =>
                                x.id === s.id
                                  ? { ...x, completed: e.target.checked }
                                  : x,
                              ),
                            )
                          }
                        />
                      )}
                      <div className="field">
                        <label className="sr-only" htmlFor={s.id}>
                          Subtask {i + 1}
                        </label>
                        <input
                          id={s.id}
                          value={s.title}
                          maxLength={160}
                          aria-invalid={!!errors[`subtasks.${i}.title`]}
                          aria-describedby={
                            errors[`subtasks.${i}.title`]
                              ? `${s.id}-error`
                              : undefined
                          }
                          onChange={(e) =>
                            patch(
                              "subtasks",
                              v.subtasks.map((x) =>
                                x.id === s.id
                                  ? { ...x, title: e.target.value }
                                  : x,
                              ),
                            )
                          }
                        />
                        {errors[`subtasks.${i}.title`] && (
                          <span id={`${s.id}-error`}>
                            <FieldError
                              message={errors[`subtasks.${i}.title`]}
                            />
                          </span>
                        )}
                      </div>
                      <TooltipButton
                        type="button"
                        className="icon-button"
                        aria-label={`Remove subtask ${i + 1}`}
                        tooltip="Remove subtask"
                        onClick={() =>
                          patch(
                            "subtasks",
                            v.subtasks.filter((x) => x.id !== s.id),
                          )
                        }
                      >
                        <Trash2 size={18} aria-hidden="true" />
                      </TooltipButton>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
          <NotesEditor
            label="Task notes"
            value={v.notes}
            onChange={(value) => patch("notes", value)}
            open={notesOpen}
            onOpenChange={setNotesOpen}
            disabled={save.isPending}
            error={errors.notes}
          />
          <Disclosure
            label="More options"
            open={moreOpen}
            onToggle={(event) => {
              if (event.currentTarget.open !== moreOpen)
                setMoreOpen(event.currentTarget.open);
            }}
          >
            <div className="form-stack">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor={`${id}-priority`}>Priority</label>
                  <ChoiceSelect
                    id={`${id}-priority`}
                    label="Priority"
                    value={v.priority}
                    disabled={save.isPending}
                    options={(["none", "low", "medium", "high"] as const).map(
                      (value) => ({
                        value,
                        label:
                          value === "none"
                            ? "No priority"
                            : value[0]!.toUpperCase() + value.slice(1),
                      }),
                    )}
                    onChange={(value) => patch("priority", value)}
                  />
                </div>
                <CalendarDateControl
                  label="Planned day"
                  timezone={timezone}
                  value={v.plannedDate ?? ""}
                  fallbackDate={date}
                  optional
                  disabled={save.isPending}
                  error={errors.plannedDate}
                  onChange={(value) => patch("plannedDate", value || null)}
                />
              </div>
              <div className="field">
                <label htmlFor={`${id}-tags`}>Tags</label>
                <input
                  id={`${id}-tags`}
                  aria-label="Tags"
                  value={tags}
                  aria-invalid={!!tagError}
                  aria-describedby={tagError ? `${id}-tags-error` : undefined}
                  onChange={(e) => setTags(e.target.value)}
                />
                {tagError && (
                  <span id={`${id}-tags-error`} role="alert">
                    <FieldError message={tagError} />
                  </span>
                )}
              </div>
            </div>
          </Disclosure>
        </fieldset>
      </div>
      <div
        className={back ? "creator-footer editor-actions" : "editor-actions"}
      >
        <button
          type="button"
          className="button"
          disabled={save.isPending}
          onClick={() => void cancel()}
        >
          Cancel
        </button>
        <button
          className="button primary"
          type="submit"
          disabled={save.isPending}
        >
          {save.isPending
            ? "Saving…"
            : future
              ? "Save future occurrences"
              : task
                ? "Save task"
                : "Create task"}
        </button>
      </div>
      <CommandError command={save} />
    </form>
  );
}
