import { DayWorkspace } from "@/features/workspace/day-workspace";
import { Empty, PageHeading } from "@/components/ui/feedback";

export default function SleepPage() {
  return (
    <DayWorkspace domain="Sleep">
      <PageHeading title="Sleep" />
      <Empty>Sleep tracking isn’t available yet.</Empty>
    </DayWorkspace>
  );
}
