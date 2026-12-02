"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { fixCardsWithClaude } from "@/app/(app)/design/actions";

/** Queues an enrich run for just these cards. The laptop runner picks it up within a minute. */
export function HealthFix({ slugs, label }: { slugs: string[]; label: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="health-fix">
      <button
        type="button"
        className="btn secondary bar-btn"
        disabled={pending || state?.ok === true}
        onClick={() => start(async () => {
          const r = await fixCardsWithClaude(slugs);
          setState(r.ok ? { ok: true, text: "Queued. The laptop runner picks it up within a minute." } : { ok: false, text: r.error });
        })}
      >
        <Sparkles size={14} strokeWidth={1.5} /> {label}
      </button>
      {state && <span className={state.ok ? "hint" : "error"} role={state.ok ? "status" : "alert"}>{state.text}</span>}
    </span>
  );
}
