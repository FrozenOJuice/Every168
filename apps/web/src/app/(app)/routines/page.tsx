import { DayWorkspace } from "@/features/workspace/day-workspace";
import { notFound } from "next/navigation";
import { features } from "@/lib/release";
import { RoutinesPage } from "@/features/routines/routines-page";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ routine?: string }>;
}) {
  if (!features.routines) notFound();
  return (
    <DayWorkspace domain="Routines">
      <RoutinesPage routineId={(await searchParams).routine} />
    </DayWorkspace>
  );
}
