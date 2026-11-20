"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { taskInput, type TaskInput } from "@168hours/contracts";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { Toast, useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useCommand, CommandError } from "@/lib/use-command";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { invalidateTasks } from "./tasks-shared";

export function QuickAddTask({
  projectId,
  onOpen,
}: {
  projectId?: string;
  onOpen: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const cache = useQueryClient();
  const toast = useToast();
  const save = useCommand({
    mutationFn: (value: TaskInput, key: string) => api.createTask(value, key),
    onSuccess: async (task) => {
      setName("");
      toast.show({
        message: "Task added",
        kind: "success",
        action: { label: "Open task", onClick: () => onOpen(task.id) },
      });
      await invalidateTasks(cache);
    },
  });
  useUnsavedChanges(
    !!name.trim() || save.isPending,
    "Your unsaved task will be discarded.",
    save.isPending,
    () => setName(""),
  );
  useEffect(() => {
    if (save.isSuccess && !save.isPending)
      input.current?.focus({ preventScroll: true });
  }, [save.isPending, save.isSuccess]);
  return (
    <>
      <form
        className="tasks-quick-add"
        aria-label="Quick add task"
        autoComplete="off"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending || !name.trim()) return;
          const parsed = taskInput.safeParse({
            title: name,
            projectId: projectId ?? null,
          });
          if (parsed.success) save.mutate(parsed.data);
        }}
      >
        <label className="sr-only" htmlFor={id}>
          Quick task name
        </label>
        <input
          ref={input}
          id={id}
          value={name}
          placeholder="What needs doing?"
          maxLength={160}
          enterKeyHint="done"
          disabled={save.isPending}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        />
        <TooltipButton
          type="submit"
          className="button primary icon-button"
          aria-label="Add quick task"
          tooltip="Add task · Enter"
          disabled={save.isPending || !name.trim()}
        >
          <Plus size={18} aria-hidden="true" />
        </TooltipButton>
      </form>
      <CommandError command={save} />
      {toast.notice && (
        <Toast
          key={toast.notice.id}
          {...toast.notice}
          action={
            toast.notice.action
              ? { ...toast.notice.action, disabled: save.isPending }
              : undefined
          }
          onDismiss={() => toast.dismiss()}
        />
      )}
    </>
  );
}
