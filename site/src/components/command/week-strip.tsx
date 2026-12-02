"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import type { WeekDay, WeekEvent } from "@/lib/week";

const fmtTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h === 0 && m === 0 ? "12 am" : `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

/** Monday–Sunday strip of what runs on its own and what is due from you. Click an item for a centered explainer. */
export function WeekStrip({ days }: { days: WeekDay[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<WeekEvent | null>(null);
  const show = (e: WeekEvent) => {
    setOpen(e);
    dialog.current?.showModal();
  };
  const range = `${days[0].dayNum}–${days[6].dayNum}`;
  return (
    <section className="week" aria-label={`This week, ${range}`}>
      <div className="week-scroll">
        <ol className="week-grid">
          {days.map((d) => (
            <li key={d.date} className="week-day" data-today={d.isToday} data-past={d.isPast}>
              <p className="week-day-head">
                <span>{d.label}</span> <span className="mono">{d.dayNum}</span>
              </p>
              <ul className="week-events">
                {d.events.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="week-event" data-kind={e.kind} data-overdue={!!e.overdue} onClick={() => show(e)}>
                      <span className="week-event-time mono">{e.time ? fmtTime(e.time) : e.overdue ? "Due" : "Today"}</span>
                      <span className="week-event-title">{e.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
      <p className="week-habit">By hand, no schedule: take Watch notes while you watch (Alt+N on YouTube).</p>
      <dialog ref={dialog} className="lightbox week-dialog" aria-labelledby="week-dialog-title" onClose={() => setOpen(null)} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        {open && (
          <div className="lightbox-body">
            <button type="button" className="icon-btn lightbox-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={16} strokeWidth={1.5} /></button>
            <p className="week-dialog-meta">
              <span className="cc-step-kind" data-kind={open.kind}>{open.kind === "you" ? "You" : "Auto"}</span>
              <span className="mono">
                {new Date(`${open.day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
                {open.time ? ` · ${fmtTime(open.time)}` : ""}
              </span>
            </p>
            <h2 id="week-dialog-title" className="drawer-title">{open.title}</h2>
            <p className="week-dialog-what">{open.what}</p>
            <Link className="cc-cta" href={open.href} onClick={() => dialog.current?.close()}>Open</Link>
          </div>
        )}
      </dialog>
    </section>
  );
}
