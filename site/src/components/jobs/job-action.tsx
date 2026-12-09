"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRoleByLink } from "@/app/(app)/jobs/actions";
import { RunButton } from "@/components/command/run-button";

/** Jobs Main action: paste a job link and Add role, or Fetch jobs now. The only place the link box lives. */
export function JobAction({ last }: { last: string }) {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <form
        className="hcard-link"
        onSubmit={(e) => {
          e.preventDefault();
          if (!url.trim()) return;
          start(async () => {
            const r = await addRoleByLink(url);
            setNote(r.ok ? { text: r.message, error: false } : { text: r.error, error: true });
            if (r.ok) {
              setUrl("");
              router.refresh();
            }
          });
        }}
      >
        <label htmlFor="role-link" className="visually-hidden">Job link</label>
        <input id="role-link" className="input" value={url} placeholder="Paste a job link…" onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn" disabled={pending || !url.trim()}>{pending ? "Reading…" : "Add role"}</button>
      </form>
      {note && <p className={note.error ? "error" : "hint"} role={note.error ? "alert" : "status"}>{note.text}</p>}
      <RunButton kind="fetch-jobs" label="Fetch jobs now" last={last} />
    </>
  );
}
