"use client";
import { useScrollbarInset } from "@/lib/use-scrollbar-inset";
import { useHydrated } from "@/lib/use-hydrated";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { ApiError, uncertainWrite } from "@168hours/api-client";
import {
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
  type Path,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
// A domain journal can defer recovery UI to the form that owns the live attempt.
export const FormRecoveryContext = createContext<
  ((id: string, active: boolean) => void) | null
>(null);
export const FormDisabledContext = createContext(false);
export const FormBusyContext = createContext<((busy: boolean) => void) | null>(
  null,
);
export function useZodForm<T extends FieldValues>(
  schema: z.ZodType<T>,
  defaults: NoInfer<DefaultValues<T>>,
) {
  const values =
    schema instanceof z.ZodObject
      ? (Object.fromEntries(
          Object.entries(defaults).filter(([key]) => key in schema.shape),
        ) as DefaultValues<T>)
      : defaults;
  return useForm<T>({
    resolver: zodResolver(schema as z.ZodType<T, T>) as Resolver<T>,
    defaultValues: values,
  });
}
export function Form<T extends FieldValues>({
  form,
  onSubmit,
  children,
  retrySafe = true,
  disabled = false,
  footer,
  onInvalid,
  autoComplete = "off",
}: {
  form: UseFormReturn<T>;
  autoComplete?: "on" | "off";
  retrySafe?: boolean;
  disabled?: boolean;
  onSubmit: (values: T, requestKey: string) => Promise<void>;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onInvalid?: () => void;
}) {
  const scrollRef = useScrollbarInset<HTMLDivElement>();
  const [pending, setPending] = useState<{ values: T; key: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const ready = useHydrated();
  const [stale, setStale] = useState(false);
  const running = useRef(false);
  const reportBusy = useContext(FormBusyContext);
  const reportRecovery = useContext(FormRecoveryContext);
  const recoveryId = useId();
  const retryRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    reportRecovery?.(recoveryId, saving || !!pending);
    return () => reportRecovery?.(recoveryId, false);
  }, [saving, pending, recoveryId, reportRecovery]);
  useEffect(() => {
    if (pending && !saving) retryRef.current?.focus({ preventScroll: true });
  }, [pending, saving]);
  useEffect(() => {
    reportBusy?.(saving || !!pending);
    return () => reportBusy?.(false);
  }, [saving, pending, reportBusy]);
  async function save(values: T) {
    if (running.current) return;
    running.current = true;
    setSaving(true);
    const attempt = pending ?? {
      values: structuredClone(values),
      key: crypto.randomUUID(),
    };
    form.clearErrors("root");
    setStale(false);
    try {
      await onSubmit(attempt.values, attempt.key);
      setPending(null);
    } catch (error) {
      setPending(retrySafe && uncertainWrite(error) ? attempt : null);
      setStale(error instanceof ApiError && error.code === "STALE_REVISION");
      if (error instanceof z.ZodError) {
        for (const issue of error.issues)
          if (issue.path.length)
            form.setError(issue.path.join(".") as Path<T>, {
              message: issue.message,
            });
      }
      form.setError("root", {
        message:
          error instanceof z.ZodError
            ? error.issues.map((issue) => issue.message).join(" ")
            : error instanceof Error
              ? error.message
              : "Unable to save. Please try again.",
      });
    } finally {
      running.current = false;
      setSaving(false);
    }
  }
  const retryAction = pending ? (
    <button
      ref={retryRef}
      className="button primary form-retry"
      type="button"
      onClick={() => void save(pending.values)}
      disabled={saving}
    >
      {saving ? "Retrying…" : "Retry save"}
    </button>
  ) : null;
  const feedback = (form.formState.errors.root || pending || stale) && (
    <div className="form-feedback">
      <p role="alert" className="error">
        {pending
          ? "We couldn't confirm this save. Your input is kept. Retry to check the same change."
          : form.formState.errors.root?.message}
      </p>
      {!footer && retryAction}
      {stale && (
        <button
          className="button"
          type="button"
          onClick={() => window.location.reload()}
        >
          Reload latest (discard edits)
        </button>
      )}
    </div>
  );
  const body = (
    <>
      <fieldset
        className="form-stack"
        disabled={!ready || disabled || !!pending || saving}
      >
        {children}
      </fieldset>
      {feedback}
    </>
  );
  return (
    <FormProvider {...form}>
      <FormDisabledContext.Provider
        value={!ready || disabled || !!pending || saving}
      >
        <form
          autoComplete={autoComplete}
          noValidate
          onSubmit={(event) => void form.handleSubmit(save, onInvalid)(event)}
          className="form-stack"
        >
          {footer ? (
            <div
              ref={scrollRef}
              className="form-scroll-body"
              tabIndex={pending ? 0 : undefined}
            >
              {body}
            </div>
          ) : (
            body
          )}
          {footer && (
            <fieldset
              className="form-footer"
              disabled={pending ? saving : !ready || disabled || saving}
            >
              {pending ? retryAction : footer}
            </fieldset>
          )}
        </form>
      </FormDisabledContext.Provider>
    </FormProvider>
  );
}
export function Field({
  name,
  label,
  hideLabel = false,
  type = "text",
  children,
  optional = false,
  step,
  min,
  max,
  help,
  placeholder,
  autoComplete = "off",
  required = false,
  onChange,
}: {
  name: string;
  label: string;
  hideLabel?: boolean;
  type?: string;
  children?: React.ReactNode;
  optional?: boolean;
  step?: number | string;
  min?: number | string;
  max?: number | string;
  help?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const { register, getFieldState, formState, control } = useFormContext();
  const selected = useWatch({ control, name });
  const error = getFieldState(name, formState).error;
  const numeric = type === "number";
  const registration = register(name, {
    setValueAs: numeric
      ? (v: unknown) =>
          v === "" || v === null || v === undefined
            ? optional
              ? null
              : NaN
            : Number(v)
      : optional
        ? (v: string) => (v === "" ? null : v)
        : undefined,
  });
  const props = {
    id,
    ...registration,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => {
      void registration.onChange(event);
      onChange?.(event.target.value);
    },
    "aria-invalid": !!error,
    "aria-describedby": error ? id + "-error" : help ? id + "-help" : undefined,
    required,
  };
  return (
    <div className="field">
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      {children ? (
        <select
          {...props}
          value={
            typeof selected === "string" || typeof selected === "number"
              ? selected
              : ""
          }
        >
          {children}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} autoComplete={autoComplete} rows={3} />
      ) : type === "password" ? (
        <div className="password-field">
          <input
            {...props}
            type={passwordVisible ? "text" : "password"}
            autoComplete={autoComplete}
          />
          <button
            className="icon-button password-toggle"
            type="button"
            aria-label={passwordVisible ? "Hide password" : "Show password"}
            aria-controls={id}
            onClick={() => setPasswordVisible((visible) => !visible)}
          >
            {passwordVisible ? (
              <EyeOff size={20} aria-hidden="true" />
            ) : (
              <Eye size={20} aria-hidden="true" />
            )}
          </button>
        </div>
      ) : (
        <input
          {...props}
          type={type}
          placeholder={placeholder}
          step={step}
          min={min}
          max={max}
          autoComplete={autoComplete}
        />
      )}
      {help && <small id={id + "-help"}>{help}</small>}
      {error && (
        <small id={id + "-error"} className="error" role="alert">
          {error.message}
        </small>
      )}
    </div>
  );
}
export function Submit({ children = "Save" }: { children?: React.ReactNode }) {
  const {
    formState: { isSubmitting },
  } = useFormContext();
  return (
    <button className="button primary" type="submit" disabled={isSubmitting}>
      {isSubmitting ? "Saving…" : children}
    </button>
  );
}
