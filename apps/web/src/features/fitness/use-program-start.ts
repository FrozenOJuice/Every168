"use client";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ProgramWorkoutShortcut } from "@168hours/contracts";
import { api } from "@/lib/api";
import { useCommand } from "@/lib/use-command";
import { useWorkoutStart } from "./active-workouts";
import { invalidateFitness } from "./fitness-cache";

export function useProgramStart(p: ProgramWorkoutShortcut) {
  const router = useRouter();
  const cache = useQueryClient();
  const startWorkout = useWorkoutStart();
  const begin = useCommand({
    mutationFn: (
      v: { sequence: number; version: number; startedAt: string },
      key: string,
    ) =>
      api.beginTrainingProgram(
        p.id,
        { sequence: v.sequence, startedAt: v.startedAt },
        v.version,
        key,
      ),
    onSuccess: (w) => {
      invalidateFitness(cache);
      router.push(`/fitness/session/${w.id}`);
    },
  });
  function requestStart() {
    void startWorkout.request(() =>
      begin.mutate({
        sequence: p.next.sequence,
        version: p.version,
        startedAt: new Date().toISOString(),
      }),
    );
  }
  return { begin, startWorkout, requestStart };
}
