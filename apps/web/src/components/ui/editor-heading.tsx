"use client";
import type { ReactNode } from "react";
import { ArrowLeft, Star } from "lucide-react";
import Link from "next/link";
import { TooltipButton } from "./tooltip-button";

export function EditorHeading({
  title,
  level = 2,
  back,
  children,
}: {
  title: string;
  level?: 2 | 3;
  back?: ReactNode;
  children?: ReactNode;
}) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <header className="editor-heading">
      <div className="editor-heading-back">{back}</div>
      <Heading>{title}</Heading>
      <div className="editor-heading-actions">{children}</div>
    </header>
  );
}

export function EditorBack({
  label,
  href,
  onClick,
  disabled = false,
}: {
  label: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const content = (
    <>
      <ArrowLeft size={18} aria-hidden="true" />
      <span className="editor-back-label">{label}</span>
    </>
  );
  return href ? (
    <Link
      href={href}
      className="fitness-back editor-back"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        if (disabled) event.preventDefault();
      }}
    >
      {content}
    </Link>
  ) : (
    <button
      type="button"
      className="fitness-back editor-back"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {content}
    </button>
  );
}

export function EditorFavourite({
  label = "Favourite",
  value,
  onChange,
  disabled = false,
}: {
  label?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <TooltipButton
      type="button"
      className="icon-button editor-favourite"
      aria-label={label}
      aria-pressed={value}
      tooltip={value ? "Remove from favourites" : "Add to favourites"}
      disabled={disabled}
      onClick={() => onChange(!value)}
    >
      <Star
        size={18}
        fill={value ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </TooltipButton>
  );
}
