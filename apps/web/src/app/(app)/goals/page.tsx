import { DayWorkspace } from "@/features/workspace/day-workspace";
import { notFound } from "next/navigation";
import { features } from "@/lib/release";
import { GoalsPage } from "@/features/goals/goals-page";
export default function Page() {
  if (!features.goals) notFound();
  return (
    <DayWorkspace domain="Goals">
      <GoalsPage />
    </DayWorkspace>
  );
}
