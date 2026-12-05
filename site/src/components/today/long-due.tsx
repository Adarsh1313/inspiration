"use client";

import Link from "next/link";
import { dueDone, dueSnooze } from "@/app/(app)/today/actions";
import { useAct } from "@/components/jobs/pipeline";
import type { DueItem } from "@/lib/today/morning";

const KIND = { loop: "Loop", idea: "Idea", issue: "Issue" } as const;

/** Right rail: overdue loops and stale project ideas and issues, oldest first. */
export function LongDue({ items }: { items: DueItem[] }) {
  const { act, pending, error } = useAct();
  return (
    <aside className="ldue" aria-labelledby="ldue-h">
      <h2 id="ldue-h" className="dpicks-label">Long due <span className="mono">{items.length}</span></h2>
      {items.length === 0 ? (
        <p className="hint">Nothing overdue.</p>
      ) : (
        <ul>
          {items.map((i) => (
            <li key={`${i.kind}:${i.id}:${i.title}`} className="ldue-item">
              <p className="ldue-meta"><span className="chip chip-muted">{KIND[i.kind]}</span> {i.where} · <span className="mono">{i.days}d</span></p>
              <p className="ldue-title">{i.title}</p>
              <div className="ldue-acts">
                <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dueDone(i.kind, i.id))}>Done</button>
                <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dueSnooze(i.kind, i.kind === "loop" ? i.id : i.projectId!))}>Snooze 1 day</button>
                {i.href.startsWith("/") ? <Link className="link" href={i.href}>Open</Link> : <a className="link" href={i.href} target="_blank" rel="noopener noreferrer">Open</a>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </aside>
  );
}
