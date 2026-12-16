"use client";
import { NotebookPen } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import type { ExerciseCue } from "@168hours/contracts";
import { api } from "@/lib/api";
import { CommandError, useCommand } from "@/lib/use-command";

type Note = { liveNote?: string | null; showNextTime?: boolean };
export function LiveNote({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: Note;
  disabled: boolean;
  onChange: (next: Note) => void;
}) {
  const id = useId();
  return (
    <details className="fitness-set-note">
      <summary>
        <NotebookPen size={15} aria-hidden="true" />
        {label}
        {value.liveNote?.trim() && (
          <span className="muted text-small">
            {" "}
            · {value.showNextTime ? "Show next time" : "Workout note"}
          </span>
        )}
      </summary>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={4000}
        disabled={disabled}
        value={value.liveNote ?? ""}
        onChange={(event) =>
          onChange({
            liveNote: event.target.value,
            showNextTime: !!event.target.value.trim() && !!value.showNextTime,
          })
        }
      />
      <label>
        <input
          type="checkbox"
          disabled={disabled || !value.liveNote?.trim()}
          checked={!!value.showNextTime}
          onChange={(event) =>
            onChange({
              liveNote: value.liveNote,
              showNextTime: event.target.checked,
            })
          }
        />{" "}
        Show next time I do this exercise
      </label>
    </details>
  );
}

export function ExerciseCues({
  sessionId,
  exerciseId,
}: {
  sessionId: string;
  exerciseId: string;
}) {
  const cache = useQueryClient();
  const cues = useQuery({
    queryKey: ["fitness", "exercise-cues", sessionId, exerciseId],
    queryFn: () => api.getExerciseCues(sessionId, exerciseId),
  });
  const dismiss = useCommand({
    mutationFn: (cue: ExerciseCue, key: string) =>
      api.dismissExerciseCue(cue, key),
    onSuccess: () =>
      cache.invalidateQueries({ queryKey: ["fitness", "exercise-cues"] }),
    onError: () => {
      void cues.refetch();
    },
  });
  if (cues.isError)
    return (
      <p className="muted">
        Exercise notes couldn’t load.{" "}
        <button
          type="button"
          className="button"
          onClick={() => void cues.refetch()}
        >
          Retry notes
        </button>
      </p>
    );
  if (!cues.data?.length) return null;
  return (
    <aside
      className="fitness-next-notes"
      aria-label="Notes from previous workouts"
    >
      <h3>From previous workouts</h3>
      {cues.data.map((cue) => (
        <div key={cue.subjectId}>
          <p>{cue.note}</p>
          <small>
            {cue.title}
            {cue.setNumber !== null && ` · Set ${cue.setNumber}`}
          </small>
          <button
            type="button"
            className="button"
            disabled={dismiss.isPending}
            onClick={() => dismiss.mutate(cue)}
          >
            Dismiss cue
          </button>
        </div>
      ))}
      <CommandError command={dismiss} />
    </aside>
  );
}
