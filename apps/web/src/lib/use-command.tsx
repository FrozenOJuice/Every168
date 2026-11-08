"use client";
import { useLayoutEffect, useRef, useState, useContext, useId } from "react";
import { useMutation } from "@tanstack/react-query";
import { SaveNotice } from "@/components/ui/save-notice";
import { FormRecoveryContext } from "@/components/ui/form";
import { ApiError, uncertainWrite } from "@168hours/api-client";

/** One UI intent keeps one request key until the server confirms its outcome. */
export function useCommand<T, V = void>(options: {
  mutationFn: (variables: V, key: string) => Promise<T>;
  onSuccess?: (result: T) => unknown;
  onError?: (error: Error) => unknown;
  persistence?: { key: string; parse: (value: unknown) => V };
}) {
  const initialPersistence = useRef(options.persistence);
  const [recovered, setRecovered] = useState<{
    variables: V;
    key: string;
  } | null>(null);
  const [restored, setRestored] = useState(false);
  const [storageError, setStorageError] = useState<Error | null>(null);
  const attempt = useRef<{ variables: V; key: string } | null>(null);
  const running = useRef(false);
  useLayoutEffect(() => {
    const persistence = initialPersistence.current;
    if (!persistence) return;
    try {
      const value = JSON.parse(
        sessionStorage.getItem(persistence.key) ?? "null",
      );
      if (
        !value ||
        typeof value.key !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(value.key)
      )
        return;
      const pending = {
        variables: persistence.parse(value.variables),
        key: value.key as string,
      };
      attempt.current = pending;
      // Restore browser storage after hydration, before the first interactive paint.
      setRecovered(pending);
      setRestored(true);
    } catch {
      // Invalid recovery data cannot be replayed safely.
    }
  }, []);
  const mutation = useMutation({
    mutationFn: ({ variables, key }: { variables: V; key: string }) =>
      options.mutationFn(variables, key),
    onSuccess: options.onSuccess,
    onError: options.onError,
    retry: false,
    onSettled: (_data, error) => {
      running.current = false;
      if (!uncertainWrite(error)) {
        attempt.current = null;
        setRestored(false);
        if (options.persistence)
          try {
            sessionStorage.removeItem(options.persistence.key);
          } catch {}
      }
    },
  });
  const needsRetry = restored || uncertainWrite(mutation.error);
  return {
    recoveredVariables: recovered?.variables,
    error:
      storageError ??
      mutation.error ??
      (restored
        ? new Error("Confirm the previous change before continuing.")
        : null),
    isSuccess: mutation.isSuccess,
    isPending: mutation.isPending || needsRetry,
    needsRetry,
    retrying: mutation.isPending,
    mutate(variables: V) {
      if (running.current || attempt.current) return;
      const next = { variables, key: crypto.randomUUID() };
      if (options.persistence) {
        try {
          sessionStorage.setItem(options.persistence.key, JSON.stringify(next));
          setStorageError(null);
        } catch {
          setStorageError(
            new Error(
              "Local recovery storage is unavailable. Your change has not been sent. Enable storage and try again.",
            ),
          );
          return;
        }
      }
      running.current = true;
      attempt.current = next;
      mutation.mutate(next);
    },
    retry() {
      if (running.current || !attempt.current) return;
      running.current = true;
      mutation.mutate(attempt.current);
    },
  };
}

export function CommandError({
  command,
}: {
  command: {
    error: Error | null;
    needsRetry: boolean;
    retrying: boolean;
    retry: () => void;
  };
}) {
  const [dismissedError, setDismissedError] = useState<Error | null>(null);
  const reportRecovery = useContext(FormRecoveryContext);
  const id = useId();
  useLayoutEffect(() => {
    reportRecovery?.(id, command.needsRetry);
    return () => reportRecovery?.(id, false);
  }, [reportRecovery, id, command.needsRetry]);
  if (!command.error || command.error === dismissedError) return null;
  return (
    <SaveNotice>
      <p className="error">{command.error.message}</p>
      {command.needsRetry && (
        <button
          type="button"
          className="button"
          disabled={command.retrying}
          onClick={command.retry}
        >
          Retry same change
        </button>
      )}
      {command.error instanceof ApiError &&
        command.error.code === "STALE_REVISION" && (
          <button
            type="button"
            className="button"
            onClick={() => window.location.reload()}
          >
            Reload latest
          </button>
        )}
      {!command.needsRetry && (
        <button
          type="button"
          className="button"
          onClick={() => setDismissedError(command.error)}
        >
          Dismiss
        </button>
      )}
    </SaveNotice>
  );
}
