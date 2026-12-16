import type {
  FitnessDayLinks,
  TargetPeerRevision,
  ProgramTargetPeer,
  WeightRecordsQuery,
  WeightRecords,
  WorkoutRecords,
  FitnessOverview,
  ExerciseReport,
  ExerciseReportQuery,
  ProgressExercise,
  ProgressExerciseQuery,
  WorkoutComparison,
  StrengthPlan,
  NextStrengthWorkout,
  StrengthPlanInput,
  StrengthPlanQuery,
  StrengthScheduleInput,
  Exercise,
  ExerciseInput,
  ExerciseDuplicateInput,
  ExerciseCatalogEntry,
  ExerciseLibraryQuery,
  Workout,
  WorkoutHistoryItem,
  ExerciseCue,
  WorkoutStartInput,
  WorkoutUpdateInput,
  Cardio,
  CardioInput,
  StrengthProgress,
  StrengthProgressQuery,
  Page,
  WorkoutHistoryQuery,
  CardioHistoryQuery,
} from "@168hours/contracts";
import { writeHeaders, body, query, type Http } from "./http";
export function exerciseClient(http: Http) {
  return {
    getFitnessOverview: (date?: string) =>
      http<FitnessOverview>(
        "/api/v1/fitness-progress" + query({ date, weeks: 1 }),
      ),
    getProgressExercises: (q: Partial<ProgressExerciseQuery> = {}) =>
      http<Page<ProgressExercise>>(
        "/api/v1/fitness-progress/exercises" + query(q),
      ),
    getExerciseReport: (id: string, q: Partial<ExerciseReportQuery> = {}) =>
      http<ExerciseReport>(
        "/api/v1/fitness-progress/exercises/" + id + query(q),
      ),
    getExerciseWeightRecords: (
      id: string,
      q: Partial<WeightRecordsQuery> = {},
    ) =>
      http<WeightRecords>(
        "/api/v1/fitness-progress/exercises/" +
          id +
          "/weight-records" +
          query(q),
      ),
    getWorkoutRecords: (id: string) =>
      http<WorkoutRecords>(
        "/api/v1/fitness-progress/workouts/" + id + "/records",
      ),
    getWorkoutComparison: (id: string) =>
      http<WorkoutComparison>("/api/v1/fitness-progress/workouts/" + id),
    getExerciseCatalog: () =>
      http<ExerciseCatalogEntry[]>("/api/v1/exercise-catalog"),
    useCatalogExercise: (key: string, requestKey?: string) =>
      http<Exercise>("/api/v1/exercises/from-catalog", {
        method: "POST",
        headers: writeHeaders(requestKey),
        body: body({ key }),
      }),
    getNextStrengthWorkout: () =>
      http<{ workout: NextStrengthWorkout }>(
        "/api/v1/strength-plans/next",
      ).then((result) => result.workout),
    getStrengthPlans: (q: Partial<StrengthPlanQuery> = {}) =>
      http<Page<StrengthPlan>>("/api/v1/strength-plans" + query(q)),
    getFitnessDayLinks: (date: string) =>
      http<FitnessDayLinks>(
        "/api/v1/strength-plans/day-links" + query({ date }),
      ),
    getStrengthPlanForBlock: (id: string) =>
      http<{ plan: StrengthPlan | null }>(
        "/api/v1/strength-plan-for-block/" + id,
      ).then((result) => result.plan),
    getStrengthPlan: (id: string) =>
      http<StrengthPlan>("/api/v1/strength-plans/" + id),
    createStrengthPlan: (v: StrengthPlanInput, key?: string) =>
      http<StrengthPlan>("/api/v1/strength-plans", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateStrengthPlan: (
      id: string,
      v: StrengthPlanInput,
      version: number,
      key?: string,
    ) =>
      http<StrengthPlan>("/api/v1/strength-plans/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    previewProgramTargets: (id: string, v: StrengthPlanInput) =>
      http<ProgramTargetPeer[]>(
        "/api/v1/strength-plans/" + id + "/program-targets/preview",
        {
          method: "POST",
          body: body(v),
        },
      ),
    applyProgramTargets: (
      id: string,
      workout: StrengthPlanInput,
      version: number,
      peers: TargetPeerRevision[],
      key?: string,
    ) =>
      http<StrengthPlan>("/api/v1/strength-plans/" + id + "/program-targets", {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body({ workout, peers }),
      }),
    favouriteStrengthPlan: (
      id: string,
      favourite: boolean,
      version: number,
      key?: string,
    ) =>
      http<StrengthPlan>("/api/v1/strength-plans/" + id + "/favourite", {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body({ favourite }),
      }),
    deleteStrengthPlan: (id: string, version: number, key?: string) =>
      http<{ ok: true }>("/api/v1/strength-plans/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
    scheduleStrengthPlan: (
      id: string,
      v: StrengthScheduleInput,
      version: number,
      key?: string,
    ) =>
      http<StrengthPlan>("/api/v1/strength-plans/" + id + "/schedule", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    beginStrengthPlan: (
      id: string,
      startedAt: string,
      version: number,
      key?: string,
    ) =>
      http<Workout>("/api/v1/strength-plans/" + id + "/begin", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body({ startedAt }),
      }),
    getExercise: (id: string) => http<Exercise>("/api/v1/exercises/" + id),
    getExercises: (q: Partial<ExerciseLibraryQuery> = {}) =>
      http<Page<Exercise>>(
        "/api/v1/exercises" +
          query({
            ...q,
            equipment: q.equipment?.length ? q.equipment.join(",") : undefined,
            muscle: q.muscle?.length ? q.muscle.join(",") : undefined,
          }),
      ),
    createExercise: (v: ExerciseInput, key?: string) =>
      http<Exercise>("/api/v1/exercises", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateExercise: (
      id: string,
      v: ExerciseInput,
      version: number,
      key?: string,
    ) =>
      http<Exercise>("/api/v1/exercises/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    duplicateExercise: (input: ExerciseDuplicateInput, key?: string) =>
      http<Exercise>("/api/v1/exercises/duplicate", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(input),
      }),
    hideExercise: (
      id: string,
      hidden: boolean,
      version: number,
      key?: string,
    ) =>
      http<Exercise>(`/api/v1/exercises/${id}/hidden`, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body({ hidden }),
      }),
    deleteExercise: (id: string, version: number, key?: string) =>
      http<{ ok: true }>(`/api/v1/exercises/${id}`, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
    favouriteExercise: (
      id: string,
      favourite: boolean,
      version: number,
      key?: string,
    ) =>
      http<Exercise>("/api/v1/exercises/" + id + "/favourite", {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body({ favourite }),
      }),
    archiveExercise: (id: string, version: number, key?: string) =>
      http<Exercise>("/api/v1/exercises/" + id + "/archive", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: "{}",
      }),
    getStrengthProgress: (id: string, q: Partial<StrengthProgressQuery> = {}) =>
      http<StrengthProgress>("/api/v1/strength-progress/" + id + query(q)),
    restoreExercise: (id: string, version: number, key?: string) =>
      http<Exercise>("/api/v1/exercises/" + id + "/restore", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: "{}",
      }),
    getWorkouts: (q: Partial<WorkoutHistoryQuery> = {}) =>
      http<Page<WorkoutHistoryItem>>("/api/v1/strength-workouts" + query(q)),
    startWorkout: (v: WorkoutStartInput, key?: string) =>
      http<Workout>("/api/v1/strength-workouts", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    resumeWorkout: (
      id: string,
      resumedAt: string,
      version: number,
      key?: string,
    ) =>
      http<{ id: string }>(`/api/v1/strength-workouts/${id}/resume`, {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body({ resumedAt }),
      }),
    repeatWorkout: (id: string, version: number, key?: string) =>
      http<Workout>("/api/v1/strength-workouts/" + id + "/repeat", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: "{}",
      }),
    getExerciseCues: (workoutId: string, exerciseId: string) =>
      http<ExerciseCue[]>(
        "/api/v1/strength-workouts/" +
          workoutId +
          "/cues" +
          query({ exerciseId }),
      ),
    dismissExerciseCue: (cue: ExerciseCue, key?: string) =>
      http<{ ok: boolean }>(
        "/api/v1/strength-workouts/" + cue.workoutId + "/cues/dismiss",
        {
          method: "POST",
          headers: writeHeaders(key, cue.version),
          body: body({ subjectId: cue.subjectId, kind: cue.kind }),
        },
      ),
    getWorkout: (id: string) =>
      http<Workout>("/api/v1/strength-workouts/" + id),
    saveWorkout: (
      id: string,
      v: WorkoutUpdateInput,
      version: number,
      key?: string,
    ) =>
      http<Workout>("/api/v1/strength-workouts/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    deleteWorkout: (id: string, version: number, key?: string) =>
      http<{ ok: true }>("/api/v1/strength-workouts/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
    getCardio: (q: Partial<CardioHistoryQuery> = {}) =>
      http<Page<Cardio>>("/api/v1/cardio-activities" + query(q)),
    logCardio: (v: CardioInput, key?: string) =>
      http<Cardio>("/api/v1/cardio-activities", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateCardio: (id: string, v: CardioInput, version: number, key?: string) =>
      http<Cardio>("/api/v1/cardio-activities/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    deleteCardio: (id: string, version: number, key?: string) =>
      http<{ ok: true }>("/api/v1/cardio-activities/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
  };
}
