"use client";
import { useCallback, type RefObject } from "react";

/** Measure native scrollbar reservation so it fits inside the page gutter. */
export function useScrollbarInset<T extends HTMLElement>(
  existingRef?: RefObject<T | null>,
) {
  return useCallback(
    (node: T | null) => {
      if (existingRef) existingRef.current = node;
      if (!node) return;
      let frame = 0;
      const measure = () => {
        const style = getComputedStyle(node);
        const border =
          parseFloat(style.borderLeftWidth) +
          parseFloat(style.borderRightWidth);
        const reserved = Math.max(
          0,
          node.offsetWidth - node.clientWidth - border,
        );
        const edges = style.scrollbarGutter.includes("both-edges") ? 2 : 1;
        const value = `${reserved / edges}px`;
        if (node.style.getPropertyValue("--editor-scrollbar-inset") !== value)
          node.style.setProperty("--editor-scrollbar-inset", value);
      };
      measure();
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(measure);
      });
      observer.observe(node);
      return () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
        if (existingRef?.current === node) existingRef.current = null;
      };
    },
    [existingRef],
  );
}
