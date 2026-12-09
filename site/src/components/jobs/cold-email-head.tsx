"use client";

import { runControl } from "@/app/(app)/actions";
import { useAct } from "@/components/jobs/pipeline";

/** "↻ Check now": queues a tracking sync; the row shows when it was last checked. */
export function CheckNow() {
  const { act, pending, error } = useAct();
  return (
    <>
      <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => runControl("sync-tracking"))}>{pending ? "Queuing" : "↻ Check now"}</button>
      {error && <span className="error" role="alert">{error}</span>}
    </>
  );
}

const STEPS: [string, "pipeline" | "email" | null][] = [["You approve a role", "pipeline"], ["Apollo finds people", null], ["Draft saved in Gmail", null], ["You send", "email"], ["Opened", "email"], ["Replied or follow-up", "email"]];

/** The flow strip under the header: one pipeline, two views. */
export function FlowStrip() {
  return (
    <section className="cflow" aria-label="One pipeline">
      <p className="hint">One flow, two views. Every role you approve runs through these steps; Pipeline and Cold email read the same rows.</p>
      <ol className="cflow-steps">
        {STEPS.map(([s, side], i) => (
          <li key={s}>{i > 0 && <span aria-hidden className="lane-arrow">→</span>}<span className="cflow-step" data-side={side ?? undefined}>{s}</span></li>
        ))}
      </ol>
      <div className="cflow-foot"><span>Pipeline shows every step</span><span>Cold email lists the sent ones, with tracking</span></div>
    </section>
  );
}
