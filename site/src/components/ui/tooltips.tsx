"use client";

import { useEffect, useRef, useState } from "react";

/** One tooltip for every [data-tip] element: it slides from target to target instead of fading in and out. */
export function Tooltips() {
  const tip = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ text: string; x: number; y: number; open: boolean }>({ text: "", x: 0, y: 0, open: false });
  useEffect(() => {
    const show = (e: Event) => {
      const el = (e.target as Element).closest?.<HTMLElement>("[data-tip]");
      if (!el) return setState((s) => (s.open ? { ...s, open: false } : s));
      const r = el.getBoundingClientRect();
      const half = (tip.current?.offsetWidth ?? 0) / 2;
      const x = Math.min(window.innerWidth - half - 8, Math.max(half + 8, r.left + r.width / 2));
      setState({ text: el.dataset.tip!, x, y: r.bottom + 8, open: true });
    };
    const hide = () => setState((s) => (s.open ? { ...s, open: false } : s));
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);
  return (
    <div ref={tip} className="tooltip" data-open={state.open} aria-hidden style={{ transform: `translate(${state.x}px, ${state.y}px) translateX(-50%)` }}>
      {state.text}
    </div>
  );
}
