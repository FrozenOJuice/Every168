import { notFound, redirect } from "next/navigation";
import { features } from "@/lib/release";
import { TasksPage } from "@/features/tasks/tasks-page";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  if ((await searchParams).view === "routines") redirect("/routines");
  if (!features.tasks) notFound();
  return <TasksPage />;
}
