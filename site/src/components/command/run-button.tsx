"use client";

import { runControl } from "@/app/(app)/actions";
import { useAct } from "@/components/jobs/pipeline";
import type { ControlKind } from "@/lib/controls";

/** One Controls run button with its last-run line. */
export function RunButton({ kind, label, last }: { kind: ControlKind; label: string; last: string }) {
  const { act, pending, error } = useAct();
  return (
    <div className="ctl-run">
      <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => runControl(kind))}>{pending ? "Queuing" : label}</button>
      <span className="hint">{last}</span>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
