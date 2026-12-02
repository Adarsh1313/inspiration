"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

/** The day panel as an overlay: closes on Esc, a click outside, or the X. The calendar underneath keeps its full width. */
export function DayOverlay({ title, closeHref, children }: { title: string; closeHref: string; children: ReactNode }) {
  const router = useRouter();
  const close = () => router.replace(closeHref, { scroll: false });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && router.replace(closeHref, { scroll: false });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, router]);
  return (
    <>
      <div className="cal-scrim" onClick={close} aria-hidden="true" />
      <aside className="cal-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="send-head">
          <h2 className="cal-title">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}><X size={14} strokeWidth={1.5} /></button>
        </div>
        {children}
      </aside>
    </>
  );
}
