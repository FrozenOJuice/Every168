"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { Food } from "@168hours/contracts";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { foodApi } from "./food-write-recovery";
import { FoodPageFormScope } from "./food-shared";
import { FoodEditor } from "./food-editor";
import { foodLibraryContext } from "./food-links";
export function FoodEditorPage({ id, date }: { id: string; date: string }) {
  const query = useQuery({
    queryKey: ["food", "food-editor", id],
    queryFn: () => foodApi.getFood(id),
    enabled: id !== "new",
    refetchOnWindowFocus: false,
  });
  if (id !== "new" && query.isPending) return <Loading />;
  if (id !== "new" && query.error && !query.data)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  if (id !== "new" && query.data?.kind !== "food")
    return <p role="alert">Food not found.</p>;
  return (
    <>
      {id !== "new" && query.error && query.data && (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      )}
      <Editor
        key={id}
        loaded={id === "new" ? undefined : query.data}
        date={date}
      />
    </>
  );
}
function Editor({ loaded, date }: { loaded?: Food; date: string }) {
  const [item] = useState(loaded);
  const router = useRouter();
  const params = useSearchParams();
  const context = foodLibraryContext(date, params);
  const details = !!item && params.get("returnTo") === "details";
  const back = details
    ? `/food/foods/${item.id}?${context}`
    : `/food?view=foods&${context}`;
  return (
    <section
      className="editor-column editor-stack food-page-editor"
      aria-label={item ? "Edit food" : "Create food"}
    >
      <FoodPageFormScope>
        <FoodEditor
          item={item}
          backHref={back}
          backLabel={details ? "Back to food" : "Back to Foods"}
          onSaved={() => router.push(back)}
          onCancel={async () => {
            if (await canNavigateAway()) router.push(back);
          }}
        />
      </FoodPageFormScope>
    </section>
  );
}
