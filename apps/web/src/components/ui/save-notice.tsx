"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// One stack per modal surface keeps concurrent feedback from overlapping.
// The registry holds only DOM containers, never request data.
const stacks = new WeakMap<
  Element,
  { element: HTMLDivElement; users: number }
>();

export function SaveNotice({
  children,
  label = "Save feedback",
}: {
  children: ReactNode;
  label?: string;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const surface = anchor.current?.closest("dialog") ?? document.body;
    let stack = stacks.get(surface);
    if (!stack) {
      const element = document.createElement("div");
      element.className = "save-feedback-stack";
      element.tabIndex = 0;
      element.setAttribute("role", "region");
      element.setAttribute("aria-label", "Save notifications");
      surface.appendChild(element);
      stack = { element, users: 0 };
      stacks.set(surface, stack);
    }
    stack.users++;
    // Attach to the originating modal before paint so its controls stay reachable.
    setHost(stack.element);
    return () => {
      stack.users--;
      if (!stack.users) {
        stack.element.remove();
        stacks.delete(surface);
      }
    };
  }, []);
  return (
    <>
      <span ref={anchor} hidden />
      {host &&
        createPortal(
          <section
            className="save-feedback-card"
            role="alert"
            aria-label={label}
          >
            {children}
          </section>,
          host,
        )}
    </>
  );
}
