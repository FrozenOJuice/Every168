"use client";
import Image from "next/image";
import { useContext, useId, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { FormDisabledContext } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { TooltipButton } from "@/components/ui/tooltip-button";
import type { Food } from "@168hours/contracts";

export function mealPhotoUrl(food: Pick<Food, "id" | "version">) {
  return `/api/v1/foods/${food.id}/photo?v=${food.version}`;
}
export function MealPhoto({ src, name }: { src: string; name: string }) {
  return (
    <Image
      className="food-meal-photo"
      src={src}
      alt={`Photo of ${name || "meal"}`}
      width={960}
      height={640}
      unoptimized
    />
  );
}
async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error("Choose a JPEG, PNG or WebP image under 10 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare this photo.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.5, 0.35]) {
      const value = canvas.toDataURL("image/jpeg", quality);
      if (value.length <= 160000) return value;
    }
    throw new Error("This photo is too detailed. Try a smaller image.");
  } finally {
    image.close();
  }
}
export function MealPhotoEditor({
  src,
  onChange,
  onBusy,
}: {
  src?: string;
  onChange: (value: string | null) => void;
  onBusy: (busy: boolean) => void;
}) {
  const disabled = useContext(FormDisabledContext);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const processing = useRef(false);
  const confirm = useConfirm();
  async function choose(file: File) {
    if (disabled || processing.current) return;
    processing.current = true;
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      onChange(await preparePhoto(file));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not read this photo. Choose another image.",
      );
    } finally {
      processing.current = false;
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <div className="food-photo-editor">
      <div className="food-photo-row">
        <button
          type="button"
          className="food-photo-drop"
          aria-label={src ? "Change photo" : "Add photo"}
          aria-busy={busy}
          data-dragging={(dragging && !disabled && !busy) || undefined}
          disabled={disabled || busy}
          onClick={() => input.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            if (disabled || busy || !event.dataTransfer.types.includes("Files"))
              return;
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = disabled || busy ? "none" : "copy";
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (!dragDepth.current) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            if (disabled || busy) return;
            const files = event.dataTransfer.files;
            if (files.length !== 1) {
              setError("Choose one photo at a time.");
              return;
            }
            void choose(files[0]!);
          }}
        >
          {src ? (
            <MealPhoto src={src} name="your meal" />
          ) : (
            <ImagePlus size={24} aria-hidden="true" />
          )}
          <span className="food-photo-prompt">
            <strong>
              {busy ? "Preparing photo…" : src ? "Change photo" : "Add photo"}
            </strong>
            <span>Drop an image here or click to choose</span>
          </span>
        </button>
        {src && (
          <TooltipButton
            type="button"
            className="icon-button"
            aria-label="Remove photo"
            tooltip="Remove photo"
            disabled={disabled || busy}
            onClick={async () => {
              if (await confirm("Remove this meal photo?")) {
                setError(null);
                onChange(null);
              }
            }}
          >
            <Trash2 size={18} aria-hidden="true" />
          </TooltipButton>
        )}
      </div>
      <input
        ref={input}
        id={id}
        type="file"
        hidden
        tabIndex={-1}
        aria-label="Meal photo"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void choose(file);
        }}
      />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
