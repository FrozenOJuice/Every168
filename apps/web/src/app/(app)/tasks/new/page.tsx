import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { features } from "@/lib/release";
import { TaskCreatorPage } from "@/features/tasks/task-creator-page";

export const metadata: Metadata = { title: "Create task · Every168" };

export default function Page() {
  if (!features.tasks) notFound();
  return <TaskCreatorPage />;
}
