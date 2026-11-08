"use client";
import { useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Check, Circle, Pencil, Trash2 } from "lucide-react";
import { z } from "zod";
import {
  groceryGenerateInput,
  groceryItemInput,
  type GroceryList,
  type GroceryItem,
} from "@168hours/contracts";
import { addDays, weekRange } from "@168hours/domain-utils";
import { Form, Field, Submit, useZodForm } from "@/components/ui/form";
import { EditorHeading, EditorBack } from "@/components/ui/editor-heading";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { useMe } from "@/features/identity/me";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { useCommand, CommandError } from "@/lib/use-command";
import { number, formatDate } from "@/lib/format";
import { useMeasurementApi, useFoodWritePending } from "./food-write-provider";
import {
  FoodDialog,
  FoodPageFormScope,
  useFoodDirty,
  invalidateFood,
} from "./food-shared";

export function FoodGroceries({
  date,
  id,
  onSelect,
}: {
  date: string;
  id: string | null;
  onSelect: (id: string | null) => void;
}) {
  const api = useMeasurementApi();
  const lists = useInfiniteQuery({
    queryKey: ["food", "grocery-lists"],
    queryFn: ({ pageParam }) =>
      api.getGroceryLists({ limit: 20, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: !id,
  });
  const list = useQuery({
    queryKey: ["food", "grocery-list", id],
    queryFn: () => api.getGroceryList(id!),
    enabled: !!id && id !== "new" && id !== "from-plans",
  });
  const pending = useFoodWritePending();
  if (id === "new" || id === "from-plans")
    return (
      <section
        className="editor-column editor-stack food-page-editor"
        aria-label="Create grocery list"
      >
        <FoodPageFormScope>
          <CreateList
            key={id}
            date={date}
            generated={id === "from-plans"}
            onSelect={onSelect}
          />
        </FoodPageFormScope>
      </section>
    );
  if (id)
    return (
      <>
        {list.error && (
          <>
            {!list.data && (
              <EditorBack
                label="Back to Groceries"
                onClick={() => onSelect(null)}
                disabled={pending}
              />
            )}
            <ErrorState error={list.error} retry={() => void list.refetch()} />
          </>
        )}
        {list.isPending ? (
          <Loading />
        ) : (
          list.data && <GroceryDetails list={list.data} onSelect={onSelect} />
        )}
      </>
    );
  const items = lists.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section className="form-stack" aria-label="Groceries">
      <div className="section-heading">
        <h2>Groceries</h2>
        <div className="row wrap">
          <button
            className="button"
            disabled={pending}
            onClick={() => onSelect("new")}
          >
            Create list
          </button>
          <button
            className="button primary"
            disabled={pending}
            onClick={() => onSelect("from-plans")}
          >
            From planned meals
          </button>
        </div>
      </div>
      {lists.error && (
        <ErrorState error={lists.error} retry={() => void lists.refetch()} />
      )}
      {lists.isPending ? (
        <Loading />
      ) : !items.length && !lists.error ? (
        <Empty>No grocery lists yet.</Empty>
      ) : (
        <div className="form-stack">
          {items.map((l) => (
            <button
              className="button grocery-list-preview"
              key={l.id}
              disabled={pending}
              onClick={() => onSelect(l.id)}
            >
              <strong>{l.name}</strong>
              <span className="muted">
                {l.items.filter((i) => i.checked).length} of {l.items.length}{" "}
                picked up
              </span>
            </button>
          ))}
        </div>
      )}
      {lists.hasNextPage && (
        <button
          className="button"
          disabled={lists.isFetchingNextPage}
          onClick={() => void lists.fetchNextPage()}
        >
          Load more lists
        </button>
      )}
    </section>
  );
}
function CreateList({
  date,
  generated,
  onSelect,
}: {
  date: string;
  generated: boolean;
  onSelect: (id: string | null) => void;
}) {
  const api = useMeasurementApi(),
    cache = useQueryClient(),
    pending = useFoodWritePending();
  const { preferences } = useMe();
  const start = weekRange(
    date,
    preferences.timezone,
    preferences.weekStartsOn,
  ).weekStart;
  const form = useZodForm(groceryGenerateInput, {
    name: generated
      ? `Groceries · ${formatDate(start, { month: "short", day: "numeric" })}`
      : "Groceries",
    from: start,
    to: addDays(start, 6),
  });
  useFoodDirty(form.formState.isDirty);
  const back = async () => {
    if (await canNavigateAway()) onSelect(null);
  };
  return (
    <Form
      form={form}
      disabled={pending}
      footer={
        <>
          <button type="button" className="button" onClick={back}>
            Cancel
          </button>
          <Submit>{generated ? "Generate list" : "Create list"}</Submit>
        </>
      }
      onSubmit={async (v, key) => {
        const saved = generated
          ? await api.generateGroceries(groceryGenerateInput.parse(v), key)
          : await api.createGroceryList({ name: v.name, items: [] }, key);
        await invalidateFood(cache);
        onSelect(saved.id);
      }}
    >
      <EditorHeading
        title="Create grocery list"
        back={
          <EditorBack
            label="Back to Groceries"
            onClick={back}
            disabled={pending}
          />
        }
      />
      <Field name="name" label="List name" />
      {generated && (
        <>
          <div className="form-grid">
            <Field name="from" label="From" type="date" />
            <Field name="to" label="Through" type="date" />
          </div>
          <p className="muted">
            Uses the current ingredients and portions of scheduled meals. This
            saved list stays unchanged when your plans change.
          </p>
        </>
      )}
    </Form>
  );
}
function GroceryDetails({
  list,
  onSelect,
}: {
  list: GroceryList;
  onSelect: (id: string | null) => void;
}) {
  const api = useMeasurementApi(),
    cache = useQueryClient(),
    pending = useFoodWritePending(),
    confirm = useConfirm();
  const [editing, setEditing] = useState<{
    list: GroceryList;
    item?: GroceryItem;
  } | null>(null);
  const [renaming, setRenaming] = useState<GroceryList | null>(null);
  const save = useCommand({
    mutationFn: (items: GroceryItem[], key: string) =>
      api.updateGroceryList(
        list.id,
        { name: list.name, items },
        list.version,
        key,
      ),
    onSuccess: async (result) => {
      cache.setQueryData(["food", "grocery-list", list.id], result);
      await invalidateFood(cache);
    },
  });
  const remove = useCommand({
    mutationFn: (_: undefined, key: string) =>
      api.deleteGroceryList(list.id, list.version, key),
    onSuccess: async () => {
      await invalidateFood(cache);
      onSelect(null);
    },
  });
  const locked = pending || save.isPending || remove.isPending;
  const checked = list.items.filter((i) => i.checked).length;
  return (
    <section className="form-stack" aria-label="Grocery list">
      <EditorHeading
        title={list.name}
        back={
          <EditorBack
            label="Back to Groceries"
            onClick={() => onSelect(null)}
            disabled={locked}
          />
        }
      />
      <div className="row between wrap">
        <p className="muted" role="status">
          {checked} of {list.items.length} picked up
        </p>
        <div className="row wrap">
          <button
            className="button primary"
            disabled={locked || list.items.length >= 200}
            onClick={() => setEditing({ list })}
          >
            Add item
          </button>
          <TooltipButton
            className="icon-button"
            tooltip="Rename list"
            aria-label="Rename list"
            disabled={locked}
            onClick={() => setRenaming(list)}
          >
            <Pencil size={18} />
          </TooltipButton>
          <TooltipButton
            className="icon-button danger"
            tooltip="Delete list"
            aria-label="Delete list"
            disabled={locked}
            onClick={async () => {
              if (
                await confirm(
                  "Delete this grocery list? Your saved meals and plans stay.",
                )
              )
                remove.mutate(undefined);
            }}
          >
            <Trash2 size={18} />
          </TooltipButton>
        </div>
      </div>
      {list.from && (
        <p className="muted">
          Planned meals: {formatDate(list.from)} – {formatDate(list.to!)}. Saved
          when generated.
        </p>
      )}
      <CommandError command={save} />
      <CommandError command={remove} />
      {!list.items.length ? (
        <Empty>No grocery items yet.</Empty>
      ) : (
        <ul className="grocery-items">
          {list.items.map((item) => (
            <li key={item.id} data-checked={item.checked}>
              <TooltipButton
                className="icon-button"
                tooltip={
                  item.checked
                    ? `Mark ${item.name} as needed`
                    : `Mark ${item.name} as picked up`
                }
                aria-label={
                  item.checked
                    ? `Mark ${item.name} as needed`
                    : `Mark ${item.name} as picked up`
                }
                aria-pressed={item.checked}
                disabled={locked}
                onClick={() =>
                  save.mutate(
                    list.items.map((i) =>
                      i.id === item.id ? { ...i, checked: !i.checked } : i,
                    ),
                  )
                }
              >
                {item.checked ? <Check size={20} /> : <Circle size={20} />}
              </TooltipButton>
              <div className="grocery-item-label">
                <strong>{item.name}</strong>
                {(item.quantity !== null || item.unit) && (
                  <span className="muted">
                    {item.quantity === null ? "" : number(item.quantity)}
                    {item.unit ? ` ${item.unit}` : ""}
                  </span>
                )}
              </div>
              <div className="row">
                <TooltipButton
                  className="icon-button"
                  tooltip={`Edit ${item.name}`}
                  aria-label={`Edit ${item.name}`}
                  disabled={locked}
                  onClick={() => setEditing({ list, item })}
                >
                  <Pencil size={18} />
                </TooltipButton>
                <TooltipButton
                  className="icon-button danger"
                  tooltip={`Remove ${item.name}`}
                  aria-label={`Remove ${item.name}`}
                  disabled={locked}
                  onClick={async () => {
                    if (await confirm(`Remove ${item.name} from this list?`))
                      save.mutate(list.items.filter((i) => i.id !== item.id));
                  }}
                >
                  <Trash2 size={18} />
                </TooltipButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <FoodDialog
          title={editing.item ? "Edit grocery item" : "Add grocery item"}
          onClose={() => setEditing(null)}
        >
          <GroceryItemForm {...editing} onSaved={() => setEditing(null)} />
        </FoodDialog>
      )}
      {renaming && (
        <FoodDialog
          title="Rename grocery list"
          onClose={() => setRenaming(null)}
        >
          <RenameList list={renaming} onSaved={() => setRenaming(null)} />
        </FoodDialog>
      )}
    </section>
  );
}
function GroceryItemForm({
  list,
  item,
  onSaved,
}: {
  list: GroceryList;
  item?: GroceryItem;
  onSaved: () => void;
}) {
  const api = useMeasurementApi(),
    cache = useQueryClient(),
    pending = useFoodWritePending();
  const form = useZodForm(groceryItemInput, {
    id: item?.id ?? crypto.randomUUID(),
    name: item?.name ?? "",
    quantity: item?.quantity ?? null,
    unit: item?.unit ?? "",
    checked: item?.checked ?? false,
  });
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={pending}
      onSubmit={async (v, key) => {
        const items = item
          ? list.items.map((i) => (i.id === item.id ? v : i))
          : [...list.items, v];
        await api.updateGroceryList(
          list.id,
          { name: list.name, items },
          list.version,
          key,
        );
        await invalidateFood(cache);
        onSaved();
      }}
    >
      <Field name="name" label="Item name" />
      <div className="form-grid">
        <Field
          name="quantity"
          label="Quantity (optional)"
          type="number"
          optional
          min={0.000001}
          max={1e12}
          step="any"
        />
        <Field name="unit" label="Unit or size (optional)" />
      </div>
      <Submit>{item ? "Save item" : "Add item"}</Submit>
    </Form>
  );
}
function RenameList({
  list,
  onSaved,
}: {
  list: GroceryList;
  onSaved: () => void;
}) {
  const api = useMeasurementApi(),
    cache = useQueryClient(),
    pending = useFoodWritePending();
  const form = useZodForm(z.object({ name: groceryGenerateInput.shape.name }), {
    name: list.name,
  });
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={pending}
      onSubmit={async (v, key) => {
        await api.updateGroceryList(
          list.id,
          { ...v, items: list.items },
          list.version,
          key,
        );
        await invalidateFood(cache);
        onSaved();
      }}
    >
      <Field name="name" label="List name" />
      <Submit>Save name</Submit>
    </Form>
  );
}
