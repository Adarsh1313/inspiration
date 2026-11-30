"use client";

import { useState, useTransition } from "react";
import { nudge } from "@/app/(app)/jobs/cold-email/actions";

/** Queue a follow-up draft (drafted overnight, never sent). Shows the nudge state once queued. */
export function NudgeButton({ id, status, due, replied }: { id: string; status: "none" | "queued" | "drafted"; due: boolean; replied: boolean }) {
  const [state, setState] = useState(status);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (replied) return null;
  if (state !== "none") return <span className="chip">{state === "queued" ? "Nudge queued" : "Follow-up drafted"}</span>;
  return (
    <div className="jrow-actions">
      <button
        type="button"
        className={due ? "btn" : "btn secondary"}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await nudge(id);
            if (r.ok) setState("queued");
            else setError(r.error);
          })
        }
      >
        Nudge
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
