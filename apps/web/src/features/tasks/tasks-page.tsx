"use client";
import { useConfirm } from "@/components/ui/confirmation-provider";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { localDate } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
import { useCalendarClock } from "@/features/planning/use-calendar-clock";
import {
  CalendarDays,
  Plus,
  Circle,
  CircleCheck,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  idSchema,
  type Task,
  type TaskQuery,
  type Project,
} from "@168hours/contracts";
import { useDomainDay } from "@/features/workspace/domain-day-context";
import { DomainDayPanel } from "@/features/workspace/domain-day-panel";
import { ChoiceSelect } from "@/components/ui/choice-select";
import { SearchField } from "@/components/ui/search-field";
import { Disclosure } from "@/components/ui/disclosure";
import { EditorBack } from "@/components/ui/editor-heading";
import { Dialog } from "@/components/ui/dialog";
import { Loading, ErrorState, Empty } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { useCommand, CommandError } from "@/lib/use-command";
import { canNavigateAway, useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { formatDate } from "@/lib/format";
import {
  TaskCompletion,
  TaskDialog,
  TaskPageFormScope,
  invalidateTasks,
} from "./tasks-shared";
import { TaskDetail } from "./task-detail";
import { ProjectEditor } from "./project-editor";
import { QuickAddTask } from "./quick-add-task";
export function TasksPage() {
  const confirm = useConfirm();

  const params = useSearchParams(),
    router = useRouter(),
    cache = useQueryClient();
  const { date, selectDate } = useDomainDay();
  const {
    preferences: { timezone },
  } = useMe();
  const now = useCalendarClock(new Date().toISOString());
  const today = localDate(now, timezone);
  const view = params.get("view") === "projects" ? "projects" : "all";
  const selected = idSchema.safeParse(params.get("task"));
  const taskId = selected.success ? selected.data : null;
  const projectParsed = idSchema.safeParse(params.get("project"));
  const projectId = projectParsed.success ? projectParsed.data : undefined;
  const [dayBusy, setDayBusy] = useState(false);
  const [dayOpen, setDayOpen] = useState(false),
    [projectEditor, setProjectEditor] = useState<
      Omit<Project, "taskCount" | "completedCount"> | "new" | null
    >(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState(params.get("q") ?? ""),
    [statusFilter, setStatus] = useState<TaskQuery["status"]>(
      (["done", "skipped", "all"] as const).find(
        (value) => value === params.get("status"),
      ) ?? "all",
    ),
    [archived, setArchived] = useState(params.get("archived") === "true"),
    [priority, setPriority] = useState<TaskQuery["priority"]>(() => {
      const value = params.get("priority");
      return value === "none" ||
        value === "low" ||
        value === "medium" ||
        value === "high"
        ? value
        : undefined;
    }),
    [tag, setTag] = useState(params.get("tag") ?? "");
  const [filterProject, setFilterProject] = useState(() => {
    const parsed = idSchema.safeParse(params.get("filterProject"));
    return parsed.success ? parsed.data : "";
  });
  const [dueFrom, setDueFrom] = useState(params.get("dueFrom") ?? "");
  const [dueTo, setDueTo] = useState(params.get("dueTo") ?? "");
  const [sort, setSort] = useState<TaskQuery["sort"]>(() => {
    const value = params.get("sort");
    return value === "due" || value === "priority" ? value : "manual";
  });
  // Older links and retained development state must not hide a task on completion.
  const status = statusFilter === "active" ? "all" : (statusFilter ?? "all");
  const effectiveProject = projectId ?? (filterProject || undefined);
  const dateError =
    dueFrom && dueTo && dueTo < dueFrom
      ? "End date must be on or after start date."
      : "";
  const hasFilters = !!(
    priority !== undefined ||
    tag ||
    status !== "all" ||
    (!projectId && filterProject) ||
    dueFrom ||
    dueTo
  );
  const activeFilters = hasFilters || archived || sort !== "manual";

  const href = (changes: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    q.set("date", date);
    for (const [k, v] of Object.entries(changes))
      if (v === null) q.delete(k);
      else q.set(k, v);
    return "/tasks?" + q;
  };
  const changed = () => invalidateTasks(cache);
  const projects = useInfiniteQuery({
    queryKey: ["tasks", "projects"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api.getTaskProjects(pageParam),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: view === "projects" || filtersOpen,
  });
  const project = useQuery({
    queryKey: ["tasks", "project", projectId],
    queryFn: () => api.getTaskProject(projectId!),
    enabled: !!projectId,
  });
  const query: Omit<TaskQuery, "cursor" | "limit"> = {
    view: "all",
    sort,
    dueFrom: dueFrom || undefined,
    dueTo: dueTo || undefined,
    date,
    q: search,
    status,
    archived: archived ? "true" : "false",
    projectId: effectiveProject,
    priority,
    tag: tag || undefined,
  };
  const { date: _listDate, ...listQuery } = query;
  const tasks = useInfiniteQuery({
    queryKey: ["tasks", "list", listQuery],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.getTasks({ ...query, cursor: pageParam, limit: 30 }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: (view !== "projects" || !!projectId) && !dateError,
  });
  const rows = tasks.data?.pages.flatMap((p) => p.items) ?? [];
  const dayLinks = useQuery({
    queryKey: ["tasks", "day-links", date],
    queryFn: () => api.getTaskDayLinks(date),
  });
  const panel = (
    <DomainDayPanel
      domain="Tasks"
      onBusyChange={setDayBusy}
      sources={["task", "task_time", "task_completion"]}
      sourceLabels={["Tasks"]}
      date={date}
      onDate={selectDate}
      plans={{
        blockIds: dayLinks.data?.blockIds ?? [],
        pending: dayLinks.isPending,
        error: dayLinks.error,
        retry: () => void dayLinks.refetch(),
      }}
      onActivity={async (a) => {
        if (!(await canNavigateAway())) return;
        setDayOpen(false);
        router.push(a.href);
      }}
      onCalendar={async () => {
        if (!(await canNavigateAway())) return;
        setDayOpen(false);
        router.push(`/?date=${date}&view=day`);
      }}
    />
  );
  const removeProject = useCommand({
    mutationFn: (_: void, key: string) =>
      api.deleteTaskProject(project.data!.id, project.data!.version, key),
    onSuccess: () => {
      changed();
      router.push(href({ project: null }));
    },
  });
  const returnQuery = new URLSearchParams(params.toString());
  returnQuery.set("date", date);
  returnQuery.delete("task");
  returnQuery.set("q", search);
  returnQuery.set("status", status ?? "all");
  returnQuery.set("sort", sort);
  returnQuery.set("archived", String(archived));
  for (const [key, value] of Object.entries({
    priority,
    tag,
    dueFrom,
    dueTo,
    filterProject,
  })) {
    if (value) returnQuery.set(key, value);
    else returnQuery.delete(key);
  }
  const createQuery = new URLSearchParams({
    date,
    returnTo: `/tasks?${returnQuery}`,
  });
  if (effectiveProject) createQuery.set("projectId", effectiveProject);
  const newTaskAction = (
    <Link className="button primary" href={`/tasks/new?${createQuery}`}>
      <Plus size={18} aria-hidden="true" /> New task
    </Link>
  );
  return (
    <div className="tasks-workspace domain-workspace">
      <div
        className="tasks-main domain-main"
        role="region"
        aria-label="Tasks content"
        tabIndex={0}
      >
        <h1 className="sr-only">Tasks</h1>
        <div className="domain-workspace-tools">
          <nav className="domain-nav tasks-nav" aria-label="Tasks views">
            {[
              ["all", "Tasks"],
              ["projects", "Projects"],
            ].map(([key, label]) => (
              <Link
                key={key}
                aria-current={
                  (
                    key === "all"
                      ? view !== "projects" && !projectId
                      : view === key || (key === "projects" && !!projectId)
                  )
                    ? "page"
                    : undefined
                }
                href={href({ view: key!, project: null, task: null })}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="domain-workspace-actions">
            <button
              className="button domain-mobile-day"
              onClick={() => setDayOpen(true)}
            >
              <CalendarDays size={18} aria-hidden="true" />
              Day
            </button>
          </div>
        </div>
        <div className="workspace-content tasks-content">
          {taskId &&
            !tasks.isPending &&
            !rows.some((task) => task.id === taskId) && (
              <section className="task-selected-card">
                <EditorBack label="Back to tasks" href={href({ task: null })} />
                <TaskPageFormScope>
                  <div role="region" aria-label="Task details">
                    <TaskDetail
                      id={taskId}
                      date={date}
                      inline
                      showHeading
                      onChanged={changed}
                      onClose={() => router.push(href({ task: null }))}
                    />
                  </div>
                </TaskPageFormScope>
              </section>
            )}
          {view === "projects" && !projectId ? (
            <>
              <div className="section-heading">
                <h2>Projects</h2>
                <button
                  className="button primary"
                  onClick={() => setProjectEditor("new")}
                >
                  <Plus size={18} aria-hidden="true" /> Create project
                </button>
              </div>
              {projects.isPending ? (
                <Loading />
              ) : projects.error ? (
                <ErrorState
                  error={projects.error}
                  retry={() => void projects.refetch()}
                />
              ) : (
                <>
                  <div className="tasks-project-grid">
                    {projects.data.pages
                      .flatMap((p) => p.items)
                      .map((p) => (
                        <Link
                          className="tasks-project-card"
                          key={p.id}
                          href={href({ project: p.id })}
                        >
                          <small>
                            {p.status[0]!.toUpperCase() + p.status.slice(1)}
                          </small>
                          <h3>{p.name}</h3>
                          {p.description && <p>{p.description}</p>}
                          <progress
                            aria-label={`${p.name} completion`}
                            value={p.completedCount}
                            max={Math.max(1, p.taskCount)}
                          />
                          <small>
                            {p.completedCount} of {p.taskCount} completed
                          </small>
                          {p.targetDate && (
                            <small>Target {formatDate(p.targetDate)}</small>
                          )}
                        </Link>
                      ))}
                  </div>
                  {projects.data.pages[0]!.items.length === 0 && (
                    <Empty>No projects yet.</Empty>
                  )}
                  {projects.hasNextPage && (
                    <button
                      className="button"
                      disabled={projects.isFetchingNextPage}
                      onClick={() => void projects.fetchNextPage()}
                    >
                      Load more projects
                    </button>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {projectId ? (
                project.isPending ? (
                  <Loading />
                ) : project.error && !project.data ? (
                  <ErrorState
                    error={project.error}
                    retry={() => void project.refetch()}
                  />
                ) : (
                  <>
                    <EditorBack
                      label="Back to Projects"
                      href={href({ view: "projects", project: null })}
                    />
                    <div className="section-heading">
                      <h2>{project.data.name}</h2>
                      <div className="action-row">
                        {newTaskAction}
                        <button
                          className="button"
                          onClick={() => setProjectEditor(project.data)}
                        >
                          Edit project
                        </button>
                      </div>
                    </div>
                    {project.data.description && (
                      <p className="task-notes">{project.data.description}</p>
                    )}
                    <p className="muted">
                      {project.data.status}
                      {project.data.targetDate
                        ? ` · Target ${formatDate(project.data.targetDate)}`
                        : ""}
                    </p>
                  </>
                )
              ) : (
                <div className="section-heading">
                  <h2>Tasks</h2>
                  {newTaskAction}
                </div>
              )}
              {(!projectId || project.data) && (
                <QuickAddTask
                  projectId={effectiveProject}
                  onOpen={async (id) => {
                    if (await canNavigateAway())
                      router.push(href({ task: id }));
                  }}
                />
              )}
              <div className="tasks-search-tools">
                <SearchField
                  label="Search tasks"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button
                  className="button"
                  aria-expanded={filtersOpen}
                  aria-controls="task-filters"
                  onClick={() => setFiltersOpen(!filtersOpen)}
                >
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  Filter & sort{activeFilters ? " •" : ""}
                </button>
              </div>
              <div id="task-filters" hidden={!filtersOpen}>
                <div className="tasks-filter-grid">
                  {!projectId && (
                    <div className="field">
                      <label htmlFor="tasks-project-filter">Project</label>
                      <ChoiceSelect
                        id="tasks-project-filter"
                        label="Filter by project"
                        value={filterProject}
                        options={[
                          { value: "", label: "All projects" },
                          ...(projects.data?.pages
                            .flatMap((p) => p.items)
                            .map((p) => ({ value: p.id, label: p.name })) ??
                            []),
                        ]}
                        onChange={setFilterProject}
                        disabled={projects.isPending}
                      />
                      {projects.error && (
                        <ErrorState
                          error={projects.error}
                          retry={() => void projects.refetch()}
                        />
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
                    </div>
                  )}
                  <div className="field">
                    <label htmlFor="tasks-sort">Sort by</label>
                    <ChoiceSelect
                      id="tasks-sort"
                      label="Sort tasks"
                      value={sort}
                      options={[
                        { value: "manual", label: "List order" },
                        { value: "due", label: "Deadline" },
                        { value: "priority", label: "Priority" },
                      ]}
                      onChange={setSort}
                    />
                  </div>
                  <label className="field">
                    Deadline from
                    <input
                      type="date"
                      aria-label="Deadline from"
                      value={dueFrom}
                      onChange={(e) => setDueFrom(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    Deadline through
                    <input
                      type="date"
                      aria-label="Deadline through"
                      value={dueTo}
                      aria-invalid={!!dateError}
                      aria-describedby={
                        dateError ? "tasks-date-error" : undefined
                      }
                      onChange={(e) => setDueTo(e.target.value)}
                    />
                  </label>

                  <div className="field">
                    <label htmlFor="tasks-status-filter">Task status</label>
                    <ChoiceSelect
                      id="tasks-status-filter"
                      label="Task status"
                      value={status ?? "all"}
                      options={[
                        { value: "done", label: "Completed" },
                        { value: "skipped", label: "Skipped" },
                        { value: "all", label: "All tasks" },
                      ]}
                      onChange={setStatus}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="tasks-priority-filter">Priority</label>
                    <ChoiceSelect
                      id="tasks-priority-filter"
                      label="Priority filter"
                      value={priority ?? ""}
                      options={[
                        { value: "", label: "All priorities" },
                        ...["none", "low", "medium", "high"].map((value) => ({
                          value,
                          label: value[0]!.toUpperCase() + value.slice(1),
                        })),
                      ]}
                      onChange={(value) =>
                        setPriority(
                          (value || undefined) as TaskQuery["priority"],
                        )
                      }
                    />
                  </div>
                  <label>
                    Tag
                    <input
                      aria-label="Filter by tag"
                      value={tag}
                      onChange={(e) => setTag(e.target.value.toLowerCase())}
                    />
                  </label>
                  <div className="field">
                    <label htmlFor="tasks-collection-filter">Collection</label>
                    <ChoiceSelect
                      id="tasks-collection-filter"
                      label="Task collection"
                      value={archived ? "archived" : "current"}
                      options={[
                        { value: "current", label: "Current tasks" },
                        { value: "archived", label: "Archived tasks" },
                      ]}
                      onChange={(value) => setArchived(value === "archived")}
                    />
                  </div>
                </div>
                <button
                  className="button"
                  onClick={() => {
                    setStatus("all");
                    setPriority(undefined);
                    setTag("");
                    setArchived(false);
                    setFilterProject("");
                    setDueFrom("");
                    setDueTo("");
                    setSort("manual");
                  }}
                >
                  Reset filters
                </button>
              </div>
              {dateError ? (
                <p className="error" role="alert" id="tasks-date-error">
                  {dateError}
                </p>
              ) : tasks.isPending ? (
                <Loading />
              ) : tasks.error && !tasks.data ? (
                <ErrorState
                  error={tasks.error}
                  retry={() => void tasks.refetch()}
                />
              ) : (
                <>
                  {tasks.error && tasks.data && (
                    <ErrorState
                      error={tasks.error}
                      retry={() => void tasks.refetch()}
                    />
                  )}
                  {rows.length === 0 ? (
                    <Empty>
                      {search.trim()
                        ? "No tasks match your search."
                        : hasFilters
                          ? "No tasks match your filters."
                          : archived
                            ? "No archived tasks."
                            : projectId
                              ? "No tasks in this project."
                              : "No tasks yet."}
                    </Empty>
                  ) : projectId && project.data ? (
                    <>
                      {[null, ...project.data.sections].map((section) => {
                        const items = rows.filter(
                          (t) => t.sectionId === (section?.id ?? null),
                        );
                        if (!items.length) return null;
                        return (
                          <section
                            key={section?.id ?? "none"}
                            className="task-project-section"
                          >
                            <h3>{section?.title ?? "Tasks"}</h3>
                            <TaskList
                              tasks={items}
                              date={today}
                              showProject={false}
                              ordered={sort === "manual"}
                              href={(id) => href({ task: id })}
                              expandedId={taskId}
                              planningDate={date}
                              onChanged={changed}
                            />
                          </section>
                        );
                      })}
                    </>
                  ) : (
                    <TaskList
                      tasks={rows}
                      date={today}
                      href={(id) => href({ task: id })}
                      expandedId={taskId}
                      planningDate={date}
                      onChanged={changed}
                    />
                  )}
                  {tasks.hasNextPage && (
                    <button
                      className="button"
                      disabled={tasks.isFetchingNextPage}
                      onClick={() => void tasks.fetchNextPage()}
                    >
                      Load more tasks
                    </button>
                  )}
                </>
              )}
              {projectId && project.data && (
                <Disclosure
                  className="tasks-project-delete"
                  label="Project actions"
                >
                  <p>
                    Deleting this project keeps its tasks as standalone tasks.
                  </p>
                  <button
                    disabled={removeProject.isPending}
                    className="button danger"
                    onClick={async () => {
                      if (
                        await confirm("Delete this project and keep its tasks?")
                      )
                        removeProject.mutate();
                    }}
                  >
                    Delete project
                  </button>
                  <CommandError command={removeProject} />
                </Disclosure>
              )}
            </>
          )}
        </div>
      </div>
      <aside className="domain-calendar-rail" aria-label="Tasks day panel">
        {panel}
      </aside>
      {dayOpen && (
        <Dialog
          title="Your day"
          busy={dayBusy}
          onClose={() => setDayOpen(false)}
        >
          {panel}
        </Dialog>
      )}
      {projectEditor && (
        <TaskDialog
          title={projectEditor === "new" ? "Create project" : "Edit project"}
          onClose={() => setProjectEditor(null)}
        >
          <ProjectEditor
            onCancel={() => setProjectEditor(null)}
            project={projectEditor === "new" ? undefined : projectEditor}
            onSaved={() => {
              setProjectEditor(null);
              changed();
            }}
          />
        </TaskDialog>
      )}
    </div>
  );
}
function TaskList({
  tasks,
  date,
  href,
  expandedId,
  planningDate,
  onChanged,
  ordered = false,
  showProject = true,
}: {
  tasks: Task[];
  date: string;
  planningDate: string;
  expandedId: string | null;
  href: (id: string | null) => string;
  onChanged: () => void;
  ordered?: boolean;
  showProject?: boolean;
}) {
  return (
    <ul className="tasks-list">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          date={date}
          planningDate={planningDate}
          expanded={expandedId === task.id}
          href={href(expandedId === task.id ? null : task.id)}
          closeHref={href(null)}
          ordered={ordered}
          showProject={showProject}
          onChanged={onChanged}
        />
      ))}
    </ul>
  );
}
function TaskRow({
  task: t,
  date,
  planningDate,
  href,
  closeHref,
  expanded,
  ordered,
  showProject,
  onChanged,
}: {
  task: Task;
  date: string;
  planningDate: string;
  href: string;
  closeHref: string;
  expanded: boolean;
  ordered: boolean;
  showProject: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [detailState, setDetailState] = useState({
    dirty: false,
    busy: false,
    editing: false,
  });
  const command = useCommand({
    mutationFn: (
      value: { version: number } & (
        | { type: "state"; status: "todo" | "done" }
        | { type: "move"; direction: "up" | "down" }
      ),
      key: string,
    ) =>
      value.type === "state"
        ? api.changeTask(t.id, { status: value.status }, value.version, key)
        : api.moveTask(t.id, value.direction, value.version, key),
    onSuccess: onChanged,
  });
  useUnsavedChanges(
    command.isPending,
    "Confirm this task change before leaving.",
    command.isPending,
  );
  const locked =
    command.isPending ||
    detailState.busy ||
    detailState.dirty ||
    detailState.editing;
  return (
    <li
      className="tasks-row"
      data-completed={t.status === "done"}
      data-expanded={expanded}
    >
      <div className="tasks-row-heading">
        <button
          type="button"
          className="icon-button task-complete"
          aria-label={`${t.status === "done" ? "Reopen" : "Complete"} ${t.title}`}
          aria-pressed={t.status === "done"}
          disabled={locked}
          onClick={() =>
            command.mutate({
              type: "state",
              status: t.status === "done" ? "todo" : "done",
              version: t.version,
            })
          }
        >
          {t.status === "done" ? (
            <CircleCheck size={20} aria-hidden="true" />
          ) : (
            <Circle size={20} aria-hidden="true" />
          )}
        </button>
        <Link
          href={href}
          className="tasks-row-content"
          aria-expanded={expanded}
          aria-controls={`task-details-${t.id}`}
          aria-disabled={command.isPending || detailState.busy || undefined}
        >
          <span className="tasks-row-summary">
            <span className="tasks-row-title">
              <strong>{t.title}</strong>
              <TaskCompletion task={t} />
            </span>
            <span className="tasks-row-meta">
              {[
                showProject ? t.projectName : null,
                t.status === "in_progress"
                  ? "In progress"
                  : t.status === "skipped"
                    ? "Skipped"
                    : null,
                t.dueDate
                  ? `${t.dueDate < date && !["done", "skipped"].includes(t.status) ? "Overdue · " : ""}Due ${formatDate(t.dueDate)}`
                  : null,
                t.plannedDate ? `Planned ${formatDate(t.plannedDate)}` : null,
                t.priority !== "none"
                  ? `${t.priority[0]!.toUpperCase() + t.priority.slice(1)} priority`
                  : null,
                t.subtasks.length
                  ? `${t.subtasks.filter((s) => s.completed).length}/${t.subtasks.length} subtasks`
                  : null,
                t.repeat ? `Repeats ${t.repeat.frequency}` : null,
                ...t.tags.map((tag) => `#${tag}`),
              ]
                .filter(Boolean)
                .map((label, i) => (
                  <span key={i}>{label}</span>
                ))}
            </span>
          </span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className="task-expand-icon"
          />
        </Link>
        {ordered && (
          <div className="task-order-actions">
            {(["up", "down"] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                className="icon-button"
                aria-label={`Move ${t.title} ${direction}`}
                disabled={locked}
                onClick={() =>
                  command.mutate({
                    type: "move",
                    direction,
                    version: t.version,
                  })
                }
              >
                {direction === "up" ? (
                  <ArrowUp size={18} aria-hidden="true" />
                ) : (
                  <ArrowDown size={18} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      <CommandError command={command} />
      {expanded && (
        <TaskPageFormScope onState={setDetailState}>
          <div
            id={`task-details-${t.id}`}
            className="task-expanded-body"
            role="region"
            aria-label="Task details"
          >
            <TaskDetail
              id={t.id}
              date={planningDate}
              inline
              onChanged={onChanged}
              onClose={() => router.push(closeHref)}
            />
          </div>
        </TaskPageFormScope>
      )}
    </li>
  );
}
