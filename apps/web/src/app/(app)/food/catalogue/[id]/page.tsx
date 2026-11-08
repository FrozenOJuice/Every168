import { notFound } from "next/navigation";
import { idSchema } from "@168hours/contracts";
import { features } from "@/lib/release";
import { FoodPage } from "@/features/food/food-page";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!features.food || !idSchema.safeParse(id).success) notFound();
  return <FoodPage foodDetail={{ type: "catalogue", id }} />;
}
