"use client";

import { confirmSuggestion, dismissSuggestion } from "@/app/(app)/jobs/cold-email/actions";
import { useAct } from "@/components/jobs/pipeline";

/** "Suggested: Interview" with Confirm and Dismiss. Nothing moves until Confirm. */
export function Suggestion({ id, suggestion, reason }: { id: string; suggestion: "interview" | "rejected"; reason: string | null }) {
  const { act, pending, error } = useAct();
  return (
    <div className="sugg" role="group" aria-label="Suggested status">
      <span className="chip ostatus" data-bucket="replied">Suggested: {suggestion === "interview" ? "Interview" : "Rejected"}</span>
      {reason && <span className="hint sugg-reason">{reason}</span>}
      <button type="button" className="btn" disabled={pending} onClick={() => act(() => confirmSuggestion(id))}>Confirm</button>
      <button type="button" className="btn secondary" disabled={pending} onClick={() => act(() => dismissSuggestion(id))}>Dismiss</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export const openSuggestion = (e: { reply_suggestion?: string | null; reply_suggestion_state?: string | null }) =>
  (e.reply_suggestion === "interview" || e.reply_suggestion === "rejected") && !e.reply_suggestion_state ? e.reply_suggestion : null;
