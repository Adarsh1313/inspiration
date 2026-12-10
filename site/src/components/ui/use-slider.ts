"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** One indicator that glides to the item marked aria-current inside the container. Transitions only, so it retargets. */
export function useSlider<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ready, setReady] = useState(false); // no glide on first paint
  useIso(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const el = root.querySelector<HTMLElement>('[aria-current="page"], [aria-current="true"], [aria-selected="true"]');
      if (!el || !el.offsetWidth) return setBox(null);
      const a = el.getBoundingClientRect();
      const b = root.getBoundingClientRect();
      setBox({ x: a.left - b.left + root.scrollLeft, y: a.top - b.top + root.scrollTop, w: a.width, h: a.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [dep]);
  useEffect(() => {
    if (!box) return;
    const f = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(f);
  }, [box]);
  const style = box ? ({ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h } as CSSProperties) : ({ opacity: 0 } as CSSProperties);
  return { ref, style, ready };
}
