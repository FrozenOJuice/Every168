import { notFound } from "next/navigation";
import { features } from "@/lib/release";
import { FoodPage } from "@/features/food/food-page";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!features.food) notFound();
  const { id } = await params;
  return <FoodPage mealDetailId={id} />;
}
