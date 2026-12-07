"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteJob, parkJob, setStage } from "@/app/(app)/jobs/actions";

type Act = "park" | "unpark" | "archive" | "delete";
const LABEL: Record<Act, string> = { park: "To be filtered", unpark: "Bring back", archive: "Archive", delete: "Delete" };

/** Row controls for Pipeline and To be filtered. Archive closes the role; Delete removes it for good after a confirm. */
export function RowActions({ id, acts, parkTo = "pipeline" }: { id: string; acts: Act[]; parkTo?: "new" | "pipeline" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const run = (a: Act) => {
    if (a === "delete" && !window.confirm("Delete this role for good? This cannot be undone.")) return;
    start(async () => {
      const r = a === "park" ? await parkJob(id, parkTo) : a === "unpark" ? await parkJob(id, null) : a === "archive" ? await setStage(id, "closed") : await deleteJob(id);
      if (r.ok) router.refresh();
      else setError(r.error);
    });
  };
  return (
    <span className="row-acts">
      {acts.map((a) => (
        <button key={a} type="button" className="link" data-danger={a === "delete" || undefined} disabled={pending} onClick={() => run(a)}>{LABEL[a]}</button>
      ))}
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}
