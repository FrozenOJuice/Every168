"use client";

import { useState, type ReactNode, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { useDomainDay } from "./domain-day-context";
import { DomainDayPanel } from "./domain-day-panel";

const noSources: readonly string[] = [];

/** Shared day layout with optional domain-specific activity sources. */
export function DayWorkspace({
  domain,
  children,
  creator = false,
  activityScope,
}: {
  domain: string;
  children: ReactNode;
  creator?: boolean;
  activityScope?: Pick<
    ComponentProps<typeof DomainDayPanel>,
    "sources" | "sourceLabels" | "plans"
  >;
}) {
  const { date, selectDate } = useDomainDay();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function navigate(href: string) {
    if (!(await canNavigateAway())) return;
    setOpen(false);
    router.push(href);
  }
  const panel = (
    <DomainDayPanel
      domain={domain}
      date={date}
      onDate={selectDate}
      sources={activityScope?.sources ?? noSources}
      sourceLabels={activityScope?.sourceLabels ?? noSources}
      plans={activityScope?.plans}
      allActivitiesOnly={!activityScope}
      onBusyChange={setBusy}
      onActivity={(activity) => void navigate(activity.href)}
      onCalendar={() => void navigate(`/?date=${date}&view=day`)}
    />
  );
  return (
    <div
      className={`day-workspace domain-workspace${creator ? " creator-workspace" : ""}`}
    >
      <div
        className="domain-main"
        role="region"
        aria-label={`${domain} content`}
        tabIndex={0}
      >
        <div className="domain-mobile-tools">
          <button className="button" onClick={() => setOpen(true)}>
            <CalendarDays size={17} aria-hidden="true" /> Day
          </button>
        </div>
        <div
          className={
            creator
              ? "domain-creator-content"
              : "domain-workspace-content form-stack"
          }
        >
          {children}
        </div>
      </div>
      <aside
        className="domain-calendar-rail"
        aria-label={`${domain} day panel`}
      >
        {panel}
      </aside>
      {open && (
        <Dialog title="Your day" busy={busy} onClose={() => setOpen(false)}>
          {panel}
        </Dialog>
      )}
    </div>
  );
}
