import { useEffect, useState, type RefObject } from "react";

export function useLongPress(
  ref: RefObject<HTMLElement | null>,
  ms: number,
  onTrigger: () => void,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const start = () => {
      cancel();
      timer = setTimeout(() => {
        try {
          navigator.vibrate?.(50);
        } catch {
          /* noop */
        }
        onTrigger();
      }, ms);
    };
    const cancel = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchend", cancel);
    el.addEventListener("touchcancel", cancel);
    el.addEventListener("touchmove", cancel);
    el.addEventListener("mousedown", start);
    el.addEventListener("mouseup", cancel);
    el.addEventListener("mouseleave", cancel);
    return () => {
      cancel();
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchend", cancel);
      el.removeEventListener("touchcancel", cancel);
      el.removeEventListener("touchmove", cancel);
      el.removeEventListener("mousedown", start);
      el.removeEventListener("mouseup", cancel);
      el.removeEventListener("mouseleave", cancel);
    };
  }, [ref, ms, onTrigger]);
}
