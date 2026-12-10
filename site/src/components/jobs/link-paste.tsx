"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRoleByLink } from "@/app/(app)/jobs/actions";
import { Confirm, useConfirm } from "@/components/ui/confirm";

/** Add a role you found yourself: paste its link. (Alt+J on any job page does the same from the browser.) */
export function LinkPaste() {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const [added, flash] = useConfirm();
  const router = useRouter();
  return (
    <form
      className="addlink"
      onSubmit={(e) => {
        e.preventDefault();
        if (!url.trim()) return;
        start(async () => {
          const r = await addRoleByLink(url);
          setNote(r.ok ? { text: r.message, error: false } : { text: r.error, error: true });
          if (r.ok) {
            flash();
            setUrl("");
            router.refresh();
          }
        });
      }}
    >
      <label htmlFor="role-link" className="visually-hidden">Job link</label>
      <input id="role-link" className="input" value={url} placeholder="Paste a job link" onChange={(e) => setUrl(e.target.value)} />
      <button type="submit" className="btn" disabled={pending || !url.trim()}>
        <Confirm done={added} word="Added">{pending ? "Reading…" : "Add role"}</Confirm>
      </button>
      {note && <p className={note.error ? "error" : "hint"} role={note.error ? "alert" : "status"}>{note.text}</p>}
    </form>
  );
}
