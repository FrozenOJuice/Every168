"use client";
import { useState } from "react";
import { useScrollbarInset } from "@/lib/use-scrollbar-inset";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Plus, SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  type CalendarActivity,
  type Food,
  type CatalogueFood,
  type FoodEntry,
  type FoodEntryDetail,
  type Water,
  type Weight,
} from "@168hours/contracts";
import { localDate } from "@168hours/domain-utils";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { api } from "@/lib/api";
import { useMe } from "@/features/identity/me";
import {
  Empty,
  ErrorState,
  Loading,
  PageHeading,
} from "@/components/ui/feedback";
import { WaterPanel } from "@/features/measurements/water-panel";
import { WeightPanel } from "@/features/measurements/weight-panel";
import { MeasurementForm } from "@/features/measurements/measurement-form";
import { MeasurementHistory } from "@/features/measurements/measurement-history";
import { FoodDialog } from "./food-shared";
import { Dialog } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import { DomainDayPanel } from "@/features/workspace/domain-day-panel";
import { useDomainDay } from "@/features/workspace/domain-day-context";
import { MealEditorPage } from "./meal-editor-page";
import { FoodLog } from "./food-log";
import { FoodsLibrary } from "./foods-library";
import { FoodDetails } from "./food-details";
import type { FoodReference } from "./food-links";
import { FoodEditorPage } from "./food-editor-page";
import { FoodGroceries } from "./food-groceries";
import { FoodPlanner } from "./food-planner";
import { MealScheduler, PlannedMeals } from "./meal-scheduling";
import { FoodLibrary } from "./food-library";
import { FoodNutrition, NutritionGoalsEditor } from "./food-nutrition";
import { FoodEntries, FoodHistory } from "./food-entries";
import { FoodWriteProvider, useFoodWritePending } from "./food-write-provider";

type Modal =
  | { type: "entry"; id: string }
  | {
      type: "log";
      food?: Food;
      catalogue?: CatalogueFood;
      entry?: FoodEntry;
      repeat?: boolean;
      mealType?: FoodEntry["mealType"];
    }
  | { type: "measurement"; kind: "water" | "weight"; item?: Water | Weight }
  | { type: "measurementHistory"; kind: "water" | "weight" };
export function FoodPage({
  mealId,
  foodId,
  foodDetail,
}: {
  mealId?: string;
  foodId?: string;
  foodDetail?: FoodReference;
}) {
  const { user } = useMe();
  return (
    <FoodWriteProvider key={user.id}>
      <FoodWorkspace mealId={mealId} foodId={foodId} foodDetail={foodDetail} />
    </FoodWriteProvider>
  );
}
function FoodWorkspace({
  mealId,
  foodId,
  foodDetail,
}: {
  mealId?: string;
  foodId?: string;
  foodDetail?: FoodReference;
}) {
  const scrollRef = useScrollbarInset<HTMLDivElement>();
  const writePending = useFoodWritePending();
  const {
    preferences: { timezone },
  } = useMe();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const today = localDate(new Date(), timezone);
  const { date } = useDomainDay();
  const selected =
    foodId || foodDetail
      ? "foods"
      : mealId
        ? "meals"
        : (params.get("view") ?? "day");
  const view =
    selected === "groceries" ||
    selected === "planner" ||
    selected === "history" ||
    selected === "targets" ||
    selected === "meals" ||
    selected === "foods"
      ? selected
      : "day";
  const [schedule, setSchedule] = useState<{ food?: Food } | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  const [dayBusy, setDayBusy] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const url = (nextView = view, nextDate = date) =>
    `/food?view=${nextView}&date=${nextDate}${nextView === "groceries" && params.get("groceryId") ? `&groceryId=${encodeURIComponent(params.get("groceryId")!)}` : ""}`;
  const q = useQuery({
    queryKey: ["nutrition", "daily", date, timezone],
    queryFn: () => api.getNutritionDaily(date),
    enabled: view === "day",
  });
  const actions = {
    onEdit: (entry: FoodEntryDetail) => setModal({ type: "log", entry }),
    onRepeat: (entry: FoodEntryDetail) =>
      setModal({ type: "log", entry, repeat: true }),
  };
  const logged = (entry: FoodEntry) => {
    setModal(null);
    const savedDate = localDate(entry.consumedAt, timezone);
    if (view !== "day" || date !== savedDate)
      router.push(url("day", savedDate));
  };
  const openLog = async () => {
    if (writePending || !(await canNavigateAway())) return;
    setDayOpen(false);
    setModal({ type: "log" });
  };
  const openActivity = async (activity: CalendarActivity) => {
    if (writePending || !(await canNavigateAway())) return;
    setDayOpen(false);
    if (activity.source.type === "food_entry")
      setModal({ type: "entry", id: activity.source.id });
    else if (["water_entry", "weight_entry"].includes(activity.source.type))
      router.push(
        url("day") +
          (activity.source.type === "water_entry"
            ? "#food-water"
            : "#food-weight"),
      );
    else router.push(activity.href);
  };
  const dayPanel = (
    <DomainDayPanel
      domain="Food"
      onBusyChange={setDayBusy}
      sources={["meal_plan", "food_entry", "water_entry", "weight_entry"]}
      sourceLabels={["Food", "Water", "Weight"]}
      date={date}
      onDate={(value) => {
        if (writePending) return;
        if (mealId || foodId || foodDetail) {
          const next = new URLSearchParams(params.toString());
          next.set("date", value);
          router.push(`${pathname}?${next}`);
        } else router.push(url(view, value));
      }}
      action={{ label: "Add food", onClick: openLog }}
      onActivity={openActivity}
      onCalendar={async () => {
        if (await canNavigateAway()) router.push(`/?date=${date}&view=day`);
      }}
    />
  );
  return (
    <div className="food-workspace domain-workspace">
      <div className="food-main domain-main">
        <h1 className="sr-only">Food</h1>
        <div className="domain-workspace-tools">
          <nav className="domain-nav food-nav" aria-label="Food navigation">
            {(
              [
                ["day", "Today"],
                ["planner", "Planner"],
                ["groceries", "Groceries"],
                ["meals", "Meals"],
                ["foods", "Foods"],
              ] as const
            ).map(([v, label]) => (
              <Link
                key={v}
                href={
                  v === "groceries"
                    ? `/food?view=groceries&date=${date}`
                    : url(v)
                }
                aria-current={
                  v === view ||
                  (v === "day" && ["targets", "history"].includes(view))
                    ? "page"
                    : undefined
                }
              >
                {label}
              </Link>
            ))}
          </nav>
          <button
            className="button domain-mobile-day"
            disabled={writePending}
            onClick={() => setDayOpen(true)}
            aria-haspopup="dialog"
          >
            <CalendarDays size={17} aria-hidden="true" />
            Day
          </button>
        </div>
        <div ref={scrollRef} className="workspace-content food-content">
          {foodDetail ? (
            <FoodDetails
              reference={foodDetail}
              date={date}
              onLog={(selection) =>
                setModal(
                  selection.type === "catalogue"
                    ? { type: "log", catalogue: selection.food }
                    : { type: "log", food: selection.food },
                )
              }
            />
          ) : foodId ? (
            <FoodEditorPage key={foodId} id={foodId} date={date} />
          ) : mealId ? (
            <MealEditorPage key={mealId} id={mealId} date={date} />
          ) : view === "groceries" ? (
            <FoodGroceries
              date={date}
              id={params.get("groceryId")}
              onSelect={(id) =>
                router.push(
                  `/food?view=groceries&date=${date}${id ? `&groceryId=${encodeURIComponent(id)}` : ""}`,
                )
              }
            />
          ) : view === "planner" ? (
            <FoodPlanner
              date={date}
              onDate={(value) => router.push(url("planner", value))}
            />
          ) : view === "targets" ? (
            <section
              className="editor-column editor-stack food-page-editor food-target-editor"
              aria-label="Nutrition targets"
            >
              <Link className="food-editor-back" href={url("day")}>
                <ArrowLeft size={18} aria-hidden="true" />
                Back to Today
              </Link>
              <PageHeading
                level={2}
                title="Nutrition targets"
                description="Choose your daily targets. Leave a field blank to track without a target."
              />
              <NutritionGoalsEditor
                onSaved={() => router.push(url("day"))}
                onCancel={() => router.push(url("day"))}
              />
            </section>
          ) : view === "day" ? (
            <div className="food-daily-grid">
              <div className="food-daily-main">
                <section className="food-daily-section">
                  <div className="food-section-heading">
                    <div>
                      <h2>
                        {date === today
                          ? "Today’s nutrition"
                          : `Nutrition for ${formatDate(date, { month: "short", day: "numeric", year: "numeric" })}`}
                      </h2>
                    </div>
                    <div className="food-log-actions">
                      <Link
                        className="button"
                        href={url("targets")}
                        aria-label="Edit nutrition targets"
                      >
                        <SlidersHorizontal size={17} aria-hidden="true" />
                        Targets
                      </Link>
                      <button
                        className="button primary"
                        disabled={writePending}
                        onClick={() => setModal({ type: "log" })}
                      >
                        <Plus size={17} aria-hidden="true" /> Log food
                      </button>
                    </div>
                  </div>
                  {q.isPending ? (
                    <Loading />
                  ) : q.error && !q.data ? (
                    <ErrorState
                      error={q.error}
                      retry={() => void q.refetch()}
                    />
                  ) : (
                    <>
                      {q.error && (
                        <ErrorState
                          error={q.error}
                          retry={() => void q.refetch()}
                        />
                      )}
                      <FoodNutrition daily={q.data!} />
                      <div className="food-log-heading">
                        <h2>Food log</h2>
                        <span>
                          {q.data!.entries.length}{" "}
                          {q.data!.entries.length === 1 ? "entry" : "entries"}
                        </span>
                      </div>
                      {q.data!.entries.length ? (
                        <>
                          <FoodEntries entries={q.data!.entries} {...actions} />
                        </>
                      ) : (
                        <>
                          <Empty>No food recorded for this day.</Empty>
                        </>
                      )}
                    </>
                  )}
                  <PlannedMeals
                    date={date}
                    onSchedule={() => setSchedule({})}
                    onSaved={(savedDate) => {
                      if (savedDate !== date)
                        router.push(url("day", savedDate));
                    }}
                  />
                  <div className="food-log-tools">
                    <Link className="button" href={url("history")}>
                      Search past entries
                    </Link>
                  </div>
                </section>
              </div>
              <aside
                className="food-measurements"
                aria-label="Water and weight"
              >
                <WaterPanel
                  date={date}
                  onLog={() => setModal({ type: "measurement", kind: "water" })}
                  onEdit={(item) =>
                    setModal({ type: "measurement", kind: "water", item })
                  }
                  onHistory={() =>
                    setModal({ type: "measurementHistory", kind: "water" })
                  }
                />
                <WeightPanel
                  date={date}
                  onLog={() =>
                    setModal({ type: "measurement", kind: "weight" })
                  }
                  onEdit={(item) =>
                    setModal({ type: "measurement", kind: "weight", item })
                  }
                  onHistory={() =>
                    setModal({ type: "measurementHistory", kind: "weight" })
                  }
                />
              </aside>
            </div>
          ) : view === "foods" ? (
            <FoodsLibrary date={date} />
          ) : view === "history" ? (
            <div className="form-stack">
              <Link className="text-button" href={url("day")}>
                Back to Today
              </Link>
              <p className="muted">
                Copy an entry to{" "}
                {formatDate(date, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
                , or choose another time when logging.
              </p>
              <FoodHistory {...actions} />
            </div>
          ) : (
            <div className="food-saved-area form-stack">
              <FoodLibrary
                createMealHref={`/food/meals/new?date=${date}`}
                onEdit={(food) =>
                  router.push(`/food/meals/${food.id}/edit?date=${date}`)
                }
                onLog={(food) => setModal({ type: "log", food })}
                onSchedule={(food) => setSchedule({ food })}
              />
            </div>
          )}
        </div>
      </div>
      <aside className="domain-calendar-rail" aria-label="Food day panel">
        {dayPanel}
      </aside>
      {dayOpen && (
        <Dialog
          title="Your day"
          busy={dayBusy}
          onClose={() => setDayOpen(false)}
        >
          {dayPanel}
        </Dialog>
      )}
      {schedule && (
        <MealScheduler
          initialFood={schedule.food}
          context={{ date, timezone }}
          onClose={() => setSchedule(null)}
          onScheduled={(result) => {
            setSchedule(null);
            router.push(url("day", result.date));
          }}
        />
      )}
      {modal && (
        <FoodDialog
          title={
            modal.type === "entry"
              ? "Edit food entry"
              : modal.type === "log"
                ? modal.entry && !modal.repeat
                  ? "Edit food entry"
                  : modal.repeat
                    ? "Copy food entry"
                    : "Log food"
                : `${modal.kind === "water" ? "Water" : "Weight"}${modal.type === "measurementHistory" ? " history" : " entry"}`
          }
          onClose={() => setModal(null)}
        >
          {modal.type === "entry" ? (
            <RecordedFood id={modal.id} date={date} onSaved={logged} />
          ) : modal.type === "log" ? (
            <FoodLog
              date={date}
              initialFood={modal.food}
              initialCatalogue={modal.catalogue}
              initialMeal={modal.mealType}
              entry={modal.entry}
              repeat={modal.repeat}
              onSaved={logged}
            />
          ) : modal.type === "measurementHistory" ? (
            <MeasurementHistory kind={modal.kind} through={date} />
          ) : (
            <MeasurementForm
              kind={modal.kind}
              item={modal.item}
              date={date}
              onSaved={(item) => {
                setModal(null);
                router.push(
                  url(
                    "day",
                    localDate(
                      "consumedAt" in item ? item.consumedAt : item.measuredAt,
                      timezone,
                    ),
                  ),
                );
              }}
            />
          )}
        </FoodDialog>
      )}
    </div>
  );
}

function RecordedFood({
  id,
  date,
  onSaved,
}: {
  id: string;
  date: string;
  onSaved: (entry: FoodEntry) => void;
}) {
  const q = useQuery({
    queryKey: ["food", "entry", id],
    queryFn: () => api.getFoodEntry(id),
  });
  return q.isPending ? (
    <Loading />
  ) : q.error ? (
    <ErrorState error={q.error} retry={() => void q.refetch()} />
  ) : (
    <FoodLog date={date} entry={q.data} onSaved={onSaved} />
  );
}
