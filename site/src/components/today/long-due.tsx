"use client";

import Link from "next/link";
import { dueDone, dueSnooze } from "@/app/(app)/today/actions";
import { useAct } from "@/components/jobs/pipeline";
import type { DueItem } from "@/lib/today/morning";

const KIND = { loop: "Loop", idea: "Idea", issue: "Issue" } as const;

/** Overdue loops and stale project ideas and issues, oldest first. */
export function LongDue({ items, extra = [] }: { items: DueItem[]; extra?: { text: string; href: string }[] }) {
  const { act, pending, error } = useAct();
  return (
    <aside className="ldue" id="long-view" aria-labelledby="ldue-h">
      <h2 id="ldue-h" className="dpicks-label">Long view <span className="mono">{items.length + extra.length}</span></h2>
      {items.length === 0 && extra.length === 0 ? (
        <p className="hint">Nothing open for 7+ days.</p>
      ) : (
        <ul>
          {extra.map((x) => (
            <li key={x.text} className="ldue-item"><p className="ldue-title"><Link className="link" href={x.href}>{x.text}</Link></p></li>
          ))}
          {items.map((i) => (
            <li key={`${i.kind}:${i.id}:${i.title}`} className="ldue-item">
              <p className="ldue-meta">{KIND[i.kind]} · {i.where} · <span className="mono">{i.days}d</span></p>
              <p className="ldue-title">{i.title}</p>
              <div className="ldue-acts">
                <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dueDone(i.kind, i.id))}>Done</button>
                <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dueSnooze(i.kind, i.kind === "loop" ? i.id : i.projectId!))}>Snooze 1 day</button>
                <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dueSnooze(i.kind, i.kind === "loop" ? i.id : i.projectId!, 365))}>Dismiss</button>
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
