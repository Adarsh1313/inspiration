"use client";

import Link from "next/link";
import { dueDone, dueSnooze } from "@/app/(app)/today/actions";
import { useAct } from "@/components/jobs/pipeline";
import { SectionHeading } from "@/components/ui/section-heading";
import type { DueItem } from "@/lib/today/morning";

const KIND = { loop: "Loop", idea: "Idea", issue: "Issue" } as const;

/** Overdue loops and stale project ideas and issues, oldest first. */
export function LongDue({ items, extra = [] }: { items: DueItem[]; extra?: { text: string; href: string }[] }) {
  const { act, pending, error } = useAct();
  return (
    <section className="pane" id="long-view" aria-labelledby="ldue-h">
      <SectionHeading id="ldue-h" title="Long view" count={items.length + extra.length} />
      {items.length === 0 && extra.length === 0 ? (
        <p className="hint">Nothing open for 7+ days.</p>
      ) : (
        <ul className="side-list">
          {extra.map((x) => (
            <li key={x.text}><Link className="link" href={x.href}>{x.text}</Link></li>
          ))}
          {items.map((i) => (
            <li key={`${i.kind}:${i.id}:${i.title}`}>
              <p className="ldue-meta">{KIND[i.kind]} · {i.where} · <span className="mono">{i.days}d</span></p>
              <p className="ldue-title">{i.title}</p>
              <div className="ldue-acts">
                <button type="button" className="btn secondary small" disabled={pending} onClick={() => act(() => dueDone(i.kind, i.id))}>Done</button>
                <button type="button" className="btn secondary small" disabled={pending} onClick={() => act(() => dueSnooze(i.kind, i.kind === "loop" ? i.id : i.projectId!))}>Snooze 1 day</button>
                <button type="button" className="btn secondary small" disabled={pending} onClick={() => act(() => dueSnooze(i.kind, i.kind === "loop" ? i.id : i.projectId!, 365))}>Dismiss</button>
                {i.href.startsWith("/") ? <Link className="link" href={i.href}>Open</Link> : <a className="link" href={i.href} target="_blank" rel="noopener noreferrer">Open</a>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
