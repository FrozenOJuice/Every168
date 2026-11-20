"use client";
import { summaryNutrients } from "@168hours/domain-utils";
import { NutritionTable } from "./full-nutrition";
import { ArrowLeft } from "lucide-react";
import { useConfirm } from "@/components/ui/confirmation-provider";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { NutritionTotals } from "@168hours/contracts";
import { Dialog } from "@/components/ui/dialog";
import { FormBusyContext } from "@/components/ui/form";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { useFoodWritePending } from "./food-write-provider";
const DirtyContext = createContext<(dirty: boolean) => void>(() => {});
export function useFoodDirty(dirty: boolean) {
  const report = useContext(DirtyContext);
  useEffect(() => {
    report(dirty);
    return () => report(false);
  }, [dirty, report]);
}
export function FoodDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const confirm = useConfirm();
  const writePending = useFoodWritePending();

  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  useUnsavedChanges(
    dirty || busy || writePending,
    "Your unsaved food changes will be discarded.",
    busy || writePending,
  );
  return (
    <Dialog
      className="food-dialog"
      title={title}
      busy={busy || writePending}
      onClose={async () => {
        if (
          !busy &&
          !writePending &&
          (!dirty || (await confirm("Discard unsaved changes?")))
        )
          onClose();
      }}
    >
      <FormBusyContext.Provider value={setBusy}>
        <DirtyContext.Provider value={setDirty}>
          {children}
        </DirtyContext.Provider>
      </FormBusyContext.Provider>
    </Dialog>
  );
}
/** Page editors use the same dirty/busy boundary as Food dialogs. */
export function FoodPageFormScope({
  children,
  message = "Your unsaved meal changes will be discarded.",
}: {
  children: ReactNode;
  message?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const pending = useFoodWritePending();
  useUnsavedChanges(dirty || busy || pending, message, busy || pending);
  return (
    <FormBusyContext.Provider value={setBusy}>
      <DirtyContext.Provider value={setDirty}>{children}</DirtyContext.Provider>
    </FormBusyContext.Provider>
  );
}
/** An inline food editor owns its close guard independently of the retained meal draft. */
export function FoodDefinitionWorkspace({
  title,
  backLabel,
  onClose,
  children,
}: {
  title: string;
  backLabel: string;
  onClose: () => void;
  children: (close: () => Promise<void>) => ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    root.current
      ?.querySelector<HTMLInputElement>("input")
      ?.focus({ preventScroll: true });
    root.current?.scrollIntoView({ block: "start" });
  }, []);
  const confirm = useConfirm();
  const pending = useFoodWritePending();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(
    dirty || busy || pending,
    "Your unsaved food changes will be discarded.",
    busy || pending,
  );
  const close = async () => {
    if (
      !busy &&
      !pending &&
      (!dirty || (await confirm("Discard unsaved food changes?")))
    )
      onClose();
  };
  return (
    <section
      ref={root}
      className="food-definition-workspace"
      aria-label={title}
    >
      <button
        type="button"
        className="fitness-back"
        disabled={busy || pending}
        onClick={() => void close()}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        {backLabel}
      </button>
      <FormBusyContext.Provider value={setBusy}>
        <DirtyContext.Provider value={setDirty}>
          {children(close)}
        </DirtyContext.Provider>
      </FormBusyContext.Provider>
    </section>
  );
}
export async function invalidateFood(cache: QueryClient) {
  await Promise.all(
    [
      "food",
      "nutrition",
      "week",
      "calendar-search",
      "calendar-activity",
      "dashboard",
    ].map((key) => cache.invalidateQueries({ queryKey: [key] })),
  );
}
export const nutrients = summaryNutrients.map(
  (n) => [n.id, n.label, n.unit] as const,
);
export function NutritionSummary({ totals }: { totals: NutritionTotals }) {
  return <NutritionTable totals={totals} />;
}
