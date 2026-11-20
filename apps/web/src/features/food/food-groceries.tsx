"use client";
import { GroceryTrips, GroceryTripSchedule } from "./grocery-scheduling";
import { useLayoutEffect, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Check,
  Circle,
  Pencil,
  Trash2,
  Plus,
  ShoppingBasket,
} from "lucide-react";
import { z } from "zod";
import {
  groceryGenerateInput,
  groceryListInput,
  groceryItemInput,
  type GroceryList,
  type GroceryItem,
} from "@168hours/contracts";
import { useFieldArray } from "react-hook-form";
import { GroceryDateRange } from "./grocery-date-range";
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
          list.data && (
            <GroceryDetails list={list.data} date={date} onSelect={onSelect} />
          )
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
            <ShoppingBasket size={18} aria-hidden="true" /> Shop planned meals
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
const groceryCreatorInput = groceryGenerateInput.safeExtend({
  items: groceryListInput.shape.items,
});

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
  const form = useZodForm(groceryCreatorInput, {
    name: "",
    items: [],
    from: start,
    to: addDays(start, 6),
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
    keyName: "rowKey",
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
          <Submit>Create list</Submit>
        </>
      }
      onSubmit={async (v, key) => {
        const saved = generated
          ? await api.generateGroceries(
              groceryGenerateInput.parse({
                name: v.name,
                from: v.from,
                to: v.to,
              }),
              key,
            )
          : await api.createGroceryList(
              groceryListInput.parse({ name: v.name, items: v.items }),
              key,
            );
        await invalidateFood(cache);
        onSelect(saved.id);
      }}
    >
      <EditorHeading
        title={generated ? "Shop planned meals" : "Create grocery list"}
        back={
          <EditorBack
            label="Back to Groceries"
            onClick={back}
            disabled={pending}
          />
        }
      />
      <Field
        name="name"
        label="List name"
        placeholder="e.g. Weekly shopping"
        required
      />
      {generated ? (
        <GroceryDateRange date={date} disabled={pending} />
      ) : (
        <section className="food-meal-section" aria-label="List items">
          <div className="food-meal-section-heading">
            <h3>Items</h3>
            <button
              type="button"
              className="button"
              disabled={pending || fields.length >= 200}
              onClick={() =>
                append(
                  {
                    id: crypto.randomUUID(),
                    name: "",
                    quantity: null,
                    unit: "",
                    checked: false,
                  },
                  { focusName: `items.${fields.length}.name` },
                )
              }
            >
              <Plus size={18} aria-hidden="true" /> Add item
            </button>
          </div>
          {!fields.length && <Empty>No items added yet.</Empty>}
          {fields.map((item, index) => (
            <div
              className="grocery-draft-item panel"
              role="group"
              aria-label={`Item ${index + 1}`}
              key={item.rowKey}
            >
              <Field name={`items.${index}.name`} label="Item name" required />
              <Field
                name={`items.${index}.quantity`}
                label="Quantity"
                type="number"
                optional
                min={0.000001}
                max={1e12}
                step="any"
              />
              <Field
                name={`items.${index}.unit`}
                label="Unit or size"
                placeholder="e.g. bags"
              />
              <TooltipButton
                type="button"
                className="icon-button danger"
                tooltip="Remove item"
                aria-label={`Remove item ${index + 1}`}
                disabled={pending}
                onClick={() => remove(index)}
              >
                <Trash2 size={18} aria-hidden="true" />
              </TooltipButton>
            </div>
          ))}
        </section>
      )}
    </Form>
  );
}
function GroceryDetails({
  list,
  date,
  onSelect,
}: {
  list: GroceryList;
  date: string;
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
  const [scheduling, setScheduling] = useState(false);
  const root = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  function openItem(item?: GroceryItem) {
    setEditing({ list, item });
    requestAnimationFrame(() => {
      const editor = root.current?.querySelector<HTMLElement>(
        "[data-grocery-editor]",
      );
      editor?.scrollIntoView({ block: "nearest" });
      editor
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    });
  }
  const returnFocus = useRef<string | null>(null);
  function closeItem() {
    returnFocus.current = editing?.item?.id ?? "add";
    setEditing(null);
  }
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
  const locked =
    pending || save.isPending || remove.isPending || !!editing || scheduling;
  useLayoutEffect(() => {
    if (locked || !returnFocus.current) return;
    const target =
      returnFocus.current === "add"
        ? addButton.current
        : root.current?.querySelector<HTMLButtonElement>(
            `[data-item-id="${returnFocus.current}"] [data-grocery-edit]`,
          );
    if (!target || target.disabled) return;
    target.focus({ preventScroll: true });
    returnFocus.current = null;
  }, [locked]);

  const checked = list.items.filter((i) => i.checked).length;
  return (
    <section ref={root} className="form-stack" aria-label="Grocery list">
      <EditorHeading
        title={list.name}
        back={
          <EditorBack
            label="Back to Groceries"
            onClick={async () => {
              if (await canNavigateAway()) onSelect(null);
            }}
            disabled={pending || save.isPending || remove.isPending}
          />
        }
      />
      <div className="form-stack grocery-progress">
        <div className="row between wrap">
          <p className="muted" role="status">
            {checked} of {list.items.length} picked up
          </p>
          <button
            ref={addButton}
            className="button primary"
            disabled={locked || list.items.length >= 200}
            onClick={() => openItem()}
          >
            <Plus size={18} aria-hidden="true" /> Add item
          </button>
        </div>
        {list.items.length > 0 && (
          <progress
            aria-label="Shopping progress"
            value={checked}
            max={list.items.length}
          />
        )}
      </div>
      {list.from && (
        <p className="muted">
          Meals scheduled {formatDate(list.from)} – {formatDate(list.to!)}
        </p>
      )}
      <CommandError command={save} />
      <CommandError command={remove} />
      {editing && !editing.item && (
        <GroceryItemEditor {...editing} onClose={closeItem} />
      )}
      {!list.items.length ? (
        !editing && <Empty>No grocery items yet.</Empty>
      ) : (
        <ul className="grocery-items">
          {list.items.map((item) =>
            editing?.item?.id === item.id ? (
              <li key={item.id} className="grocery-editing-row">
                <GroceryItemEditor {...editing} onClose={closeItem} />
              </li>
            ) : (
              <li
                key={item.id}
                data-item-id={item.id}
                data-checked={item.checked}
              >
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
                    data-grocery-edit
                    onClick={() => openItem(item)}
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
            ),
          )}
        </ul>
      )}
      <GroceryTrips listId={list.id} />
      <div className="food-meal-section action-row grocery-list-actions">
        <button
          type="button"
          className="button"
          disabled={locked}
          onClick={() => setScheduling(true)}
        >
          Schedule shopping
        </button>
        <TooltipButton
          className="button"
          tooltip="Rename list"
          aria-label="Rename list"
          disabled={locked}
          onClick={() => setRenaming(list)}
        >
          <Pencil size={18} aria-hidden="true" /> Rename list
        </TooltipButton>
        <TooltipButton
          className="button danger"
          tooltip="Delete list"
          aria-label="Delete list"
          disabled={locked}
          onClick={async () => {
            if (
              await confirm(
                "Delete this grocery list? Scheduled shopping trips stay in Calendar without this list.",
              )
            )
              remove.mutate(undefined);
          }}
        >
          <Trash2 size={18} aria-hidden="true" /> Delete list
        </TooltipButton>
      </div>
      {scheduling && (
        <GroceryTripSchedule
          list={list}
          date={date}
          onClose={() => setScheduling(false)}
        />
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
function GroceryItemEditor({
  list,
  item,
  onClose,
}: {
  list: GroceryList;
  item?: GroceryItem;
  onClose: () => void;
}) {
  return (
    <section
      className="panel form-stack grocery-inline-editor"
      data-grocery-editor
      aria-label={item ? `Edit ${item.name}` : "Add grocery item"}
    >
      <FoodPageFormScope message="Your unsaved grocery item changes will be discarded.">
        <GroceryItemForm list={list} item={item} onSaved={onClose} />
      </FoodPageFormScope>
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
  const confirm = useConfirm();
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
      <div className="grocery-item-fields">
        <Field name="name" label="Item name" required />
        <Field
          name="quantity"
          label="Quantity"
          type="number"
          optional
          min={0.000001}
          max={1e12}
          step="any"
        />
        <Field name="unit" label="Unit or size" placeholder="e.g. bags" />
      </div>
      <div className="editor-actions">
        <button
          type="button"
          className="button"
          onClick={async () => {
            if (
              !form.formState.isDirty ||
              (await confirm("Discard unsaved item changes?"))
            )
              onSaved();
          }}
        >
          Cancel
        </button>
        <Submit>{item ? "Save item" : "Add item"}</Submit>
      </div>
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
