"use client";
import { useState } from "react";
import { Disclosure } from "@/components/ui/disclosure";
import { GoalWorkPanel } from "./goal-work-panel";
import { useCommand, CommandError } from "@/lib/use-command";
import { useQueryClient } from "@tanstack/react-query";
import { Check, RotateCcw } from "lucide-react";
import type { Goal } from "@168hours/contracts";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
export function GoalCard({
  goal,
  onEdit,
}: {
  goal: Goal;
  onEdit?: (g: Goal) => void;
}) {
  const [showWork, setShowWork] = useState(false);
  const [pendingMilestones, setPendingMilestones] = useState<
    Goal["milestones"] | null
  >(null);
  const milestones = pendingMilestones ?? goal.milestones;
  const next = milestones.find((m) => !m.completed);
  const cache = useQueryClient();
  const update = useCommand({
    mutationFn: (change: Pick<Goal, "milestones" | "status">, key: string) =>
      api.updateGoal(
        goal.id,
        {
          title: goal.title,
          description: goal.description,
          categoryId: goal.categoryId,
          targetDate: goal.targetDate,
          ...change,
        },
        goal.version,
        key,
      ),
    onError: () => setPendingMilestones(null),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["goals"] });
      setPendingMilestones(null);
      await cache.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  return (
    <article className="goal-card">
      <div className="row between">
        <span className="badge">{goal.status}</span>
        {goal.targetDate && (
          <small>
            By{" "}
            {formatDate(goal.targetDate, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </small>
        )}
      </div>
      <h2>{goal.title}</h2>
      {goal.description && (
        <p className="muted text-small">{goal.description}</p>
      )}
      {!!milestones.length && (
        <Disclosure
          label={`${milestones.filter((m) => m.completed).length} of ${milestones.length} milestones`}
        >
          <ul className="routine-steps">
            {milestones.map((m) => (
              <li key={m.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={m.completed}
                    disabled={update.isPending}
                    onChange={() => {
                      const changed = milestones.map((item) =>
                        item.id === m.id
                          ? { ...item, completed: !item.completed }
                          : item,
                      );
                      setPendingMilestones(changed);
                      update.mutate({
                        status: goal.status,
                        milestones: changed,
                      });
                    }}
                  />
                  <span>{m.title}</span>
                </label>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      {next && (
        <p className="muted text-small">Next milestone · {next.title}</p>
      )}
      <Disclosure
        label="Supporting work"
        onToggle={(e) => setShowWork(e.currentTarget.open)}
      >
        {showWork && <GoalWorkPanel goalId={goal.id} />}
      </Disclosure>
      <div className="row">
        <button
          className="button"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              milestones: goal.milestones,
              status: goal.status === "completed" ? "active" : "completed",
            })
          }
        >
          {goal.status === "completed" ? (
            <RotateCcw size={15} />
          ) : (
            <Check size={15} />
          )}
          {goal.status === "completed" ? "Reopen" : "Complete"}
        </button>
        {onEdit && (
          <button
            className="button"
            disabled={update.isPending}
            onClick={() => onEdit(goal)}
          >
            Edit
          </button>
        )}
      </div>
      <CommandError command={update} />
    </article>
  );
}
