"use client";

import { useEffect, useRef, useState } from "react";

/** A number that tweens when it changes (never on first paint). Jumps under reduced motion. */
export function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    const t0 = performance.now();
    let f = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / 200);
      setShown(Math.round(start + (value - start) * (1 - (1 - p) ** 3)));
      if (p < 1) f = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(f);
  }, [value]);
  return <>{shown}</>;
}
