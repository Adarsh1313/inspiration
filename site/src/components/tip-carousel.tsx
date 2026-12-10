"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { tipsFor } from "@/lib/shortcuts";

/** One shortcut at a time: keys, what they do, prev / next, n / n, dismiss (remembered per page). */
export function TipCarousel({ area, extra = [] }: { area: string; extra?: { keys: string[]; does: string }[] }) {
  const tips = [...extra, ...tipsFor(area)].filter((t, i, a) => a.findIndex((x) => x.does === t.does) === i);
  const store = `tips-hidden:${area}`;
  const [i, setI] = useState(0);
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(localStorage.getItem(store) === "1"), [store]);
  if (hidden || tips.length === 0) return null;
  const go = (d: number) => setI((n) => (n + d + tips.length) % tips.length);
  const t = tips[i];
  return (
    <section
      className="tips"
      aria-label="Shortcut tips"
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div className="tips-body" aria-live="polite" key={i}>
        <span className="tips-keys">{t.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</span>
        <span className="tips-does">{t.does}</span>
      </div>
      <div className="tips-nav">
        <button type="button" className="icon-btn" onClick={() => go(-1)} aria-label="Previous tip" title="Previous"><ChevronLeft size={16} strokeWidth={1.5} aria-hidden /></button>
        <span className="mono tips-count">{i + 1} / {tips.length}</span>
        <button type="button" className="icon-btn" onClick={() => go(1)} aria-label="Next tip" title="Next"><ChevronRight size={16} strokeWidth={1.5} aria-hidden /></button>
        <button type="button" className="icon-btn tips-hide" onClick={() => { localStorage.setItem(store, "1"); setHidden(true); }} aria-label="Hide tips" title="Hide tips"><X size={16} strokeWidth={1.5} aria-hidden /></button>
      </div>
    </section>
  );
}
