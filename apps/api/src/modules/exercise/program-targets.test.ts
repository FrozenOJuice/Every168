import { expect, it } from "vitest";
import { plannedSetInput, type StrengthPlan } from "@168hours/contracts";
import { programTargetChanges } from "./program-targets.js";

const bench: StrengthPlan["exercises"][number] = {
  exerciseId: "bench",
  name: "Bench",
  loggingType: "reps_load",
  notes: null,
  intentTags: [],
  sets: [60, 60, 60].map((kg, index) =>
    plannedSetInput.parse({
      targetWeightKg: kg,
      targetReps: 10,
      restSeconds: index === 2 ? null : 90,
    }),
  ),
};
const updated = {
  ...bench,
  sets: bench.sets.map((set) => ({ ...set, targetWeightKg: 65 })),
};

it("skips ambiguous exercise occurrences and custom set prescriptions", () => {
  for (const peer of [
    [bench, bench],
    [
      {
        ...bench,
        sets: bench.sets.map((s, i) => ({
          ...s,
          targetWeightKg: i === 0 ? 20 : 60,
        })),
      },
    ],
    [
      {
        ...bench,
        sets: bench.sets.map((s) => ({
          ...s,
          measurementOverride: "load" as const,
        })),
      },
    ],
  ]) {
    expect(programTargetChanges([bench], [updated], peer)).toEqual({
      changes: [],
      exercises: peer,
    });
  }
  expect(
    programTargetChanges([bench, bench], [updated], [bench]).changes,
  ).toEqual([]);
});
it("preserves a peer's own reps and rest when reducing to one working set", () => {
  const peer = {
    ...bench,
    sets: bench.sets.map((s) => ({ ...s, targetReps: 8 })),
  };
  const result = programTargetChanges(
    [bench],
    [{ ...updated, sets: updated.sets.slice(0, 1) }],
    [peer],
  );
  expect(result.exercises[0]?.sets).toEqual([
    { ...peer.sets[0], targetWeightKg: 65, restSeconds: 90 },
  ]);
  expect(peer.sets).toHaveLength(3);
});
