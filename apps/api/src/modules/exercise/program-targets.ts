import {
  measurementsFor,
  type StrengthPlan,
  type StrengthPlanInput,
  type ProgramTargetChange,
} from "@168hours/contracts";

type Stored = StrengthPlan["exercises"][number];
type Edited = StrengthPlanInput["exercises"][number];

function uniform(exercise: Edited) {
  const [first] = exercise.sets;
  return (
    !!first &&
    exercise.sets.every(
      (set, index) =>
        !set.measurementOverride &&
        set.targetWeightKg === first.targetWeightKg &&
        set.targetReps === first.targetReps &&
        set.targetDurationSeconds === first.targetDurationSeconds &&
        set.targetDistanceMeters === first.targetDistanceMeters &&
        set.targetLaps === first.targetLaps &&
        (index === exercise.sets.length - 1 ||
          set.restSeconds === first.restSeconds),
    )
  );
}

function unique<T extends Edited>(rows: T[], id: string) {
  const matches = rows.filter((row) => row.exerciseId === id);
  return matches.length === 1 ? matches[0] : undefined;
}

/** Match each edited field to its previous value independently in the other workout. */
export function programTargetChanges(
  before: Stored[],
  after: Edited[],
  peer: Stored[],
) {
  const changes: ProgramTargetChange[] = [];
  const exercises = peer.map((row) => {
    const old = unique(before, row.exerciseId);
    const edited = unique(after, row.exerciseId);
    if (
      !old ||
      !edited ||
      !unique(peer, row.exerciseId) ||
      row.loggingType !== old.loggingType ||
      (edited.loggingType ?? old.loggingType) !== old.loggingType ||
      ![row, old, edited].every(uniform)
    )
      return row;
    let sets = row.sets;
    const fields = measurementsFor(old.loggingType);
    for (const field of ["targetReps", "targetWeightKg"] as const) {
      if (!fields.includes(field === "targetReps" ? "reps" : "load")) continue;
      const from = old.sets[0]![field],
        to = edited.sets[0]![field];
      if (from === to || to === null || sets[0]![field] !== from) continue;
      changes.push({ name: row.name, field, from, to });
      sets = sets.map((set) => ({ ...set, [field]: to }));
    }
    const from = old.sets.length,
      to = edited.sets.length;
    if (from !== to && row.sets.length === from) {
      changes.push({ name: row.name, field: "sets", from, to });
      const rest = sets[0]!.restSeconds;
      const last = sets.at(-1)!;
      sets = Array.from({ length: to }, (_, index) => ({
        ...(sets[index] ?? last),
        restSeconds: to === 1 || index < to - 1 ? rest : last.restSeconds,
      }));
    }
    return sets === row.sets ? row : { ...row, sets };
  });
  return { changes, exercises };
}
