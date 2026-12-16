import { ContextMenu } from "@/components/ui/context-menu";
import type { CalendarSchedulingSource } from "@/features/workspace/calendar-scheduling";
import Link from "next/link";
import { CalendarActionButtons } from "./calendar-action-controls";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { CalendarDatePicker } from "./calendar-date-picker";
import { formatDate, formatWeekRange } from "@/lib/format";
import { calendarHref, type CalendarView } from "./calendar-layout";
import { shiftPeriod } from "./calendar-dates";

export function CalendarToolbar({
  date,
  viewTargetDate,
  weekStart,
  today,
  view,
  onAdd,
  schedulingSources,
  onScheduleSource,
  onToday,
  onJump,
  onSearch,
  searchAnchor,
  searchOpen,
  filtered,
}: {
  date: string;
  viewTargetDate: string;
  weekStart: string;
  today: string;
  view: CalendarView;
  onAdd: () => void;
  schedulingSources: readonly CalendarSchedulingSource[];
  onScheduleSource: (sourceId: string) => void;
  onToday: () => void;
  onJump: (date: string) => void;
  onSearch: () => void;
  searchAnchor: RefObject<HTMLButtonElement | null>;
  searchOpen: boolean;
  filtered: boolean;
}) {
  const [jump, setJump] = useState(false);
  const [addAnchor, setAddAnchor] = useState<HTMLButtonElement | null>(null);
  const closeAdd = useCallback(() => setAddAnchor(null), []);
  const dateButton = useRef<HTMLButtonElement>(null);
  const closeJump = useCallback(() => setJump(false), []);
  const router = useRouter();
  let title: string;
  let accessibleTitle: string;
  if (view === "week") {
    ({ title, accessibleTitle } = formatWeekRange(weekStart));
  } else {
    title = formatDate(date, {
      month: "long",
      day: view === "day" ? "numeric" : undefined,
      year: "numeric",
    });
    accessibleTitle = title;
  }
  return (
    <>
      <header
        className={
          "calendar-toolbar" + (view === "day" ? " is-day-toolbar" : "")
        }
      >
        <h1 className="sr-only">Calendar</h1>
        <div className="calendar-view-tools">
          <div className="calendar-toolbar-actions">
            <button
              className="button primary calendar-add-block"
              aria-haspopup="menu"
              aria-expanded={!!addAnchor}
              onClick={(event) =>
                setAddAnchor(addAnchor ? null : event.currentTarget)
              }
            >
              <Plus size={17} aria-hidden="true" />
              <span className="calendar-add-label">Add</span>
            </button>
            <button
              ref={searchAnchor}
              className="icon-button"
              aria-label="Search and filter calendar"
              aria-pressed={filtered}
              aria-haspopup="dialog"
              aria-expanded={searchOpen}
              onClick={onSearch}
            >
              <Search size={18} />
            </button>
            <CalendarActionButtons />
            <Link
              className="button calendar-today"
              href={calendarHref(today, view)}
              scroll={false}
              onClick={onToday}
            >
              Today
            </Link>
          </div>
        </div>
        <nav
          className="segmented calendar-view-switcher"
          aria-label="Calendar view"
        >
          {(["day", "week", "month"] as const).map((item) => (
            <Link
              key={item}
              href={calendarHref(viewTargetDate, item)}
              scroll={false}
              onClick={() => {
                if (item === "week" && view !== "week") onJump(viewTargetDate);
              }}
              aria-current={view === item ? "true" : undefined}
            >
              {item[0]!.toUpperCase() + item.slice(1)}
            </Link>
          ))}
        </nav>
        <nav className="calendar-period" aria-label="Calendar dates">
          <div className="calendar-date-controls">
            <Link
              className="icon-button"
              aria-label={"Previous " + view}
              href={calendarHref(shiftPeriod(date, view, -1), view)}
              scroll={false}
            >
              <ChevronLeft size={19} />
            </Link>
            <h2>
              <button
                ref={dateButton}
                className="calendar-date-title"
                aria-label={"Jump to date, " + accessibleTitle}
                aria-haspopup="dialog"
                aria-expanded={jump}
                onClick={() => setJump(!jump)}
              >
                <span
                  className={
                    view === "week"
                      ? "calendar-date-month calendar-date-range"
                      : "calendar-date-month"
                  }
                >
                  {title}
                </span>
              </button>
            </h2>
            <Link
              className="icon-button"
              aria-label={"Next " + view}
              href={calendarHref(shiftPeriod(date, view, 1), view)}
              scroll={false}
            >
              <ChevronRight size={19} />
            </Link>
          </div>
        </nav>
      </header>
      {addAnchor && (
        <ContextMenu
          anchor={addAnchor}
          x={addAnchor.getBoundingClientRect().left}
          y={addAnchor.getBoundingClientRect().bottom + 6}
          label="Add to Calendar"
          onClose={closeAdd}
          anchorToggles
          actions={[
            { label: "Add plan", run: onAdd },
            ...schedulingSources.map((source) => ({
              label: source.actionLabel,
              run: () => onScheduleSource(source.id),
            })),
          ]}
        />
      )}
      {jump && (
        <CalendarDatePicker
          date={date}
          weekStart={weekStart}
          today={today}
          view={view}
          anchor={dateButton}
          onClose={closeJump}
          onSelect={(value) => {
            onJump(value);
            router.push(calendarHref(value, view), { scroll: false });
            setJump(false);
          }}
        />
      )}
    </>
  );
}
