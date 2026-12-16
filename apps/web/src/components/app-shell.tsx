"use client";
import { CalendarWriteNotice } from "@/features/planning/calendar-write-notice";
import { features } from "@/lib/release";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog } from "./ui/dialog";
import { BrandLink } from "./brand";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Dumbbell,
  Utensils,
  CheckSquare,
  Moon,
  Target,
  ListChecks,
  MoreHorizontal,
} from "lucide-react";
import type { Me } from "@168hours/contracts";
import { MeProvider } from "@/features/identity/me";
import { AccountMenu } from "./account-menu";
import { DomainDayProvider } from "@/features/workspace/domain-day-context";
import { AssistantLauncher } from "@/features/assistant/assistant-preview";
import { AssistantProvider } from "@/features/assistant/assistant-state";
import {
  CalendarVisitProvider,
  useCalendarVisit,
} from "@/features/planning/calendar-visit";

const sleep = ["/sleep", "Sleep", Moon] as const;
const routines = ["/routines", "Routines", ListChecks] as const;
const goals = ["/goals", "Goals", Target] as const;
const mobileMoreLinks = [routines, sleep, goals] as const;

const links = [
  ["/", "Calendar", CalendarDays],
  ["/fitness", "Fitness", Dumbbell],
  ["/food", "Food", Utensils],
  sleep,
  ["/tasks", "Tasks", CheckSquare],
  routines,
  goals,
] as const;

export function AppShell({
  me,
  children,
}: {
  me: Me;
  children: React.ReactNode;
}) {
  return (
    <CalendarVisitProvider key={me.user.id}>
      <AccountShell me={me}>{children}</AccountShell>
    </CalendarVisitProvider>
  );
}
function AccountShell({ me, children }: { me: Me; children: React.ReactNode }) {
  const path = usePathname();
  const calendar = useCalendarVisit();
  return (
    <MeProvider me={me}>
      <DomainDayProvider>
        <ReleaseAssistant key={me.user.id}>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <aside className="sidebar">
            <BrandLink href={calendar.href ?? "/"} />
            <nav aria-label="Main navigation">
              {links
                .filter(
                  ([href]) =>
                    (href !== "/food" || features.food) &&
                    (href !== "/tasks" || features.tasks),
                )
                .map(([href, label, Icon]) => (
                  <Link
                    key={href}
                    className={
                      mobileMoreLinks.some(([path]) => path === href)
                        ? "sidebar-secondary-link"
                        : undefined
                    }
                    href={href === "/" ? (calendar.href ?? href) : href}
                    aria-current={
                      (
                        href === "/"
                          ? path === "/"
                          : path === href || path.startsWith(href + "/")
                      )
                        ? "page"
                        : undefined
                    }
                  >
                    <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                ))}
              <MobileMore key={path} path={path} />
            </nav>
            <AccountMenu user={me.user} />
          </aside>
          <main id="main" className="main-content" tabIndex={-1}>
            <CalendarWriteNotice />
            {children}
          </main>
          {features.assistant && <AssistantLauncher />}
        </ReleaseAssistant>
      </DomainDayProvider>
    </MeProvider>
  );
}

function ReleaseAssistant({ children }: { children: React.ReactNode }) {
  return features.assistant ? (
    <AssistantProvider>{children}</AssistantProvider>
  ) : (
    children
  );
}

function MobileMore({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const current = mobileMoreLinks.find(
    ([href]) => path === href || path.startsWith(href + "/"),
  );
  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia("(max-width: 900px)");
    const resize = () => {
      if (!media.matches) setOpen(false);
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="mobile-more-trigger"
        aria-label="More"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-current={current ? "true" : undefined}
        onClick={() => setOpen(true)}
      >
        <MoreHorizontal size={20} strokeWidth={1.7} aria-hidden="true" />
        <span>More</span>
      </button>
      {open && (
        <Dialog
          title="More"
          onClose={() => setOpen(false)}
          className="mobile-more-dialog"
        >
          <div
            className="mobile-more-links"
            role="navigation"
            aria-label="More navigation"
          >
            {mobileMoreLinks.map(([href, label, Icon]) => (
              <Link
                key={href}
                href={href}
                aria-current={
                  path === href || path.startsWith(href + "/")
                    ? "page"
                    : undefined
                }
                onNavigate={() => setOpen(false)}
              >
                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
