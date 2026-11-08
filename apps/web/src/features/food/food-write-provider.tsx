"use client";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  useRef,
  Fragment,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { localDate } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
import { SaveNotice } from "@/components/ui/save-notice";
import { FormRecoveryContext } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import {
  foodApi,
  foodWriteEvent,
  foodWriteRunning,
  foodWriteStorageError,
  pendingFoodWrite,
  retryFoodWrite,
  setFoodWriteOwner,
} from "./food-write-recovery";

const Context = createContext(false);
export function useFoodWritePending() {
  return useContext(Context);
}
// Measurement components also serve Calendar. Only Food opts into this journal.
const ApiContext = createContext(api);
export function useMeasurementApi() {
  return useContext(ApiContext);
}

export function FoodWriteProvider({ children }: { children: ReactNode }) {
  const {
    user,
    preferences: { timezone },
  } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const cache = useQueryClient();
  const [pending, setPending] = useState(false),
    [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState(false),
    [generation, setGeneration] = useState(0);
  const [host, setHost] = useState<Element | null>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const [formOwners, setFormOwners] = useState<Set<string>>(() => new Set());
  const reportFormRecovery = useCallback((id: string, active: boolean) => {
    setFormOwners((previous) => {
      if (previous.has(id) === active) return previous;
      const next = new Set(previous);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  useLayoutEffect(() => {
    setFoodWriteOwner(user.id);
    const sync = () => {
      try {
        setPending(!!pendingFoodWrite());
        setError(foodWriteStorageError());
      } catch {
        setPending(true);
        setError(
          "Saved Food recovery could not be read. Keep this tab open and restore browser storage before continuing.",
        );
      }
      setRunning(foodWriteRunning());
      setHost(document.querySelector("dialog[open]"));
    };
    sync();
    try {
      // Hydrate the account-scoped external receipt before interaction.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecovered(!!pendingFoodWrite());
    } catch {
      setRecovered(true);
    }
    window.addEventListener(foodWriteEvent, sync);
    return () => {
      window.removeEventListener(foodWriteEvent, sync);
      setFoodWriteOwner(null);
    };
  }, [user.id]);
  useUnsavedChanges(
    pending,
    "Confirm the previous Food change before leaving.",
    pending,
  );
  useLayoutEffect(() => {
    if (recovered) retry.current?.focus();
  }, [recovered, host]);
  const notice =
    formOwners.size === 0 &&
    (recovered || !running || error) &&
    (pending || error) ? (
      <SaveNotice label="Food save recovery">
        <p>
          {error ??
            "A previous Food save needs confirmation. Retry to check it safely."}
        </p>
        {pending && (
          <button
            ref={retry}
            autoFocus={recovered}
            className="button primary"
            disabled={running}
            onClick={async () => {
              try {
                const result = await retryFoodWrite();
                setPending(!!pendingFoodWrite());
                setRecovered(false);
                setError(null);
                setGeneration((v) => v + 1);
                await Promise.all(
                  [
                    "food",
                    "nutrition",
                    "water",
                    "weight",
                    "calendar-activity",
                    "dashboard",
                  ].map((key) => cache.invalidateQueries({ queryKey: [key] })),
                );
                if (result) {
                  const next = new URLSearchParams(params.toString());
                  next.set(
                    "view",
                    params.get("view") === "planner" && result.view === "day"
                      ? "planner"
                      : result.view,
                  );
                  if ("groceryId" in result) {
                    if (result.groceryId)
                      next.set("groceryId", result.groceryId);
                    else next.delete("groceryId");
                  }
                  if (result.at)
                    next.set("date", localDate(result.at, timezone));
                  router.replace(`/food?${next}`);
                }
              } catch (e) {
                setError((e as Error).message);
                try {
                  if (!pendingFoodWrite()) {
                    setPending(false);
                    setGeneration((v) => v + 1);
                    await cache.invalidateQueries();
                  }
                } catch {
                  /* Keep unreadable recovery blocked. */
                }
              }
            }}
          >
            Retry saved change
          </button>
        )}
      </SaveNotice>
    ) : null;
  return (
    <ApiContext.Provider value={foodApi}>
      <Context.Provider value={pending}>
        {notice &&
          createPortal(notice, host?.isConnected ? host : document.body)}
        <FormRecoveryContext.Provider value={reportFormRecovery}>
          <Fragment key={generation}>{children}</Fragment>
        </FormRecoveryContext.Provider>
      </Context.Provider>
    </ApiContext.Provider>
  );
}
