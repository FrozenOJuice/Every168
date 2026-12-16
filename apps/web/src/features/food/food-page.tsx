"use client";
import { CalendarGroceryScheduler } from "./grocery-scheduling";
import type { FoodAmount } from "./food-amount";
import { useRef, useEffect, useState } from "react";
import { useScrollbarInset } from "@/lib/use-scrollbar-inset";
import Link from "next/link";
import { CalendarDays, Plus, SlidersHorizontal } from "lucide-react";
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
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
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
import { MealDetails } from "./meal-details";
import { FoodDetails } from "./food-details";
import type { FoodReference } from "./food-links";
import { FoodEditorPage } from "./food-editor-page";
import { FoodGroceries } from "./food-groceries";
import {
  MealScheduler,
  PlannedMeals,
  usePlannedMeals,
} from "./meal-scheduling";
import { FoodLibrary } from "./food-library";
import { FoodNutrition, NutritionGoalsEditor } from "./food-nutrition";
import { FoodEntries, FoodHistory } from "./food-entries";
import { FoodWriteProvider, useFoodWritePending } from "./food-write-provider";

type Modal =
  | { type: "entry"; id: string }
  | {
      type: "log";
      amount?: FoodAmount;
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
  mealDetailId,
  foodId,
  foodDetail,
}: {
  mealId?: string;
  mealDetailId?: string;
  foodId?: string;
  foodDetail?: FoodReference;
}) {
  const { user } = useMe();
  return (
    <FoodWriteProvider key={user.id}>
      <FoodWorkspace
        mealId={mealId}
        mealDetailId={mealDetailId}
        foodId={foodId}
        foodDetail={foodDetail}
      />
    </FoodWriteProvider>
  );
}
function FoodWorkspace({
  mealId,
  mealDetailId,
  foodId,
  foodDetail,
}: {
  mealId?: string;
  mealDetailId?: string;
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
      : mealId || mealDetailId
        ? "meals"
        : (params.get("view") ?? "day");
  const view =
    selected === "groceries" ||
    selected === "history" ||
    selected === "targets" ||
    selected === "meals" ||
    selected === "foods"
      ? selected
      : "day";
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft +=
        active.getBoundingClientRect().left -
        nav.getBoundingClientRect().left -
        (nav.clientWidth - active.offsetWidth) / 2;
  }, [view]);
  const [schedule, setSchedule] = useState<{ food?: Food } | null>(null);
  const [shopSchedule, setShopSchedule] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [dayBusy, setDayBusy] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const url = (nextView = view, nextDate = date) =>
    `/food?view=${nextView}&date=${nextDate}${nextView === "groceries" && params.get("groceryId") ? `&groceryId=${encodeURIComponent(params.get("groceryId")!)}` : ""}`;
  const q = useQuery({
    queryKey: ["nutrition", "daily", date, timezone],
    queryFn: () => api.getNutritionDaily(date),
    enabled: view === "day" || view === "history",
  });
  const shopping = useQuery({
    queryKey: ["food", "grocery-trips", date, timezone],
    queryFn: () => api.getGroceryTrips(date),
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
  const plans = usePlannedMeals(date, view === "day");
  const plannedMeals = (
    <PlannedMeals
      q={plans}
      date={date}
      onSchedule={() => setSchedule({})}
      onSaved={(savedDate) => {
        if (savedDate !== date) router.push(url("day", savedDate));
      }}
    />
  );
  const dayPanel = (
    <DomainDayPanel
      domain="Food"
      plans={{
        blockIds: shopping.data?.trips.map((trip) => trip.timeBlockId) ?? [],
        pending: shopping.isPending,
        truncated: shopping.data?.truncated,
        error: shopping.error,
        retry: () => void shopping.refetch(),
      }}
      onBusyChange={setDayBusy}
      sources={["meal_plan", "food_entry", "water_entry", "weight_entry"]}
      sourceLabels={["Food", "Water", "Weight"]}
      date={date}
      onDate={(value) => {
        if (writePending) return;
        if (mealId || mealDetailId || foodId || foodDetail) {
          const next = new URLSearchParams(params.toString());
          next.set("date", value);
          router.push(`${pathname}?${next}`);
        } else router.push(url(view, value));
      }}
      action={{
        label: view === "groceries" ? "Schedule shopping" : "Schedule meal",
        onClick: async () => {
          if (writePending || !(await canNavigateAway())) return;
          setDayOpen(false);
          if (view === "groceries") setShopSchedule(true);
          else setSchedule({});
        },
      }}
      onActivity={openActivity}
      onCalendar={async () => {
        if (await canNavigateAway()) router.push(`/?date=${date}&view=day`);
      }}
    />
  );
  return (
    <div className="food-workspace domain-workspace">
      <div
        className="food-main domain-main"
        role="region"
        aria-label="Food content"
        tabIndex={0}
      >
        <h1 className="sr-only">Food</h1>
        <div className="domain-workspace-tools">
          <nav
            ref={navRef}
            className="domain-nav food-nav"
            aria-label="Food navigation"
          >
            {(
              [
                ["day", "Diary"],
                ["meals", "Meals"],
                ["foods", "Foods"],
                ["groceries", "Groceries"],
                ["history", "History"],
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
                  v === view || (v === "day" && ["targets"].includes(view))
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
              key={`${foodDetail.type}:${foodDetail.id}`}
              reference={foodDetail}
              date={date}
              onLog={(selection, amount) =>
                setModal(
                  selection.type === "catalogue"
                    ? { type: "log", catalogue: selection.food, amount }
                    : { type: "log", food: selection.food, amount },
                )
              }
            />
          ) : foodId ? (
            <FoodEditorPage key={foodId} id={foodId} date={date} />
          ) : mealDetailId ? (
            <MealDetails
              id={mealDetailId}
              date={date}
              onLog={(food) => setModal({ type: "log", food })}
              onSchedule={(food) => setSchedule({ food })}
            />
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
          ) : view === "targets" ? (
            <section
              className="editor-column editor-stack food-page-editor food-target-editor"
              aria-label="Nutrition targets"
            >
              <NutritionGoalsEditor
                date={date}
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
                        {date === today ? "Today · " : ""}
                        {formatDate(date, {
                          weekday: "short",
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </h2>
                    </div>
                    <div className="food-log-actions">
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
                      <FoodNutrition
                        daily={q.data!}
                        diaryAction={
                          <Link
                            className="button"
                            href={url("targets")}
                            aria-label="Edit nutrition targets"
                          >
                            <SlidersHorizontal size={17} aria-hidden="true" />
                            Targets
                          </Link>
                        }
                      />
                    </>
                  )}
                  {plans.data?.length ? plannedMeals : null}
                  {q.data && (
                    <>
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
                  {!plans.data?.length && plannedMeals}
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
              <div className="section-heading">
                <h2>History</h2>
                <Link className="button" href={url("day")}>
                  View day
                </Link>
              </div>
              <section
                className="panel form-stack"
                aria-label="Nutrition for selected day"
              >
                <h3>
                  {formatDate(date, {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </h3>
                {q.isPending ? (
                  <Loading />
                ) : q.error && !q.data ? (
                  <ErrorState error={q.error} retry={() => void q.refetch()} />
                ) : (
                  q.data && <FoodNutrition daily={q.data} />
                )}
                {q.error && q.data && (
                  <ErrorState error={q.error} retry={() => void q.refetch()} />
                )}
              </section>
              <FoodHistory {...actions} />
            </div>
          ) : (
            <div className="food-saved-area form-stack">
              <FoodLibrary date={date} />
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
      {shopSchedule && (
        <CalendarGroceryScheduler
          context={{ date, timezone }}
          onClose={() => setShopSchedule(false)}
          onScheduled={(result) => {
            setShopSchedule(false);
            router.push(url("groceries", result.date));
          }}
        />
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
              initialAmount={modal.amount}
              initialMeal={modal.mealType}
              entry={modal.entry}
              repeat={modal.repeat}
              onSaved={logged}
              allowAnother={!modal.entry}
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
