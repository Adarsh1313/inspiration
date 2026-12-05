"use client";

import { useState, useTransition } from "react";
import { nudge } from "@/app/(app)/jobs/cold-email/actions";

/** Queue nudge 1 or 2 as a Gmail reply draft on the same thread (written overnight, never sent). Hidden when no nudge is due. */
export function NudgeButton({ id, step, queued }: { id: string; step: 0 | 1 | 2; queued: boolean }) {
  const [done, setDone] = useState(queued);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <span className="chip">Nudge queued</span>;
  if (!step) return null;
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await nudge(id);
            if (r.ok) setDone(true);
            else setError(r.error);
          })
        }
      >
        Draft nudge {step}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
