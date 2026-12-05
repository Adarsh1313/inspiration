"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRoleByLink } from "@/app/(app)/jobs/actions";

/** Add a role you found yourself: paste its link. (Alt+J on any job page does the same from the browser.) */
export function LinkPaste() {
  const [url, setUrl] = useState("");
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="paste"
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
      <label htmlFor="role-link" className="paste-label">Add a role you found</label>
      <div className="paste-row">
        <input id="role-link" className="input" value={url} placeholder="https://… job link, or press Alt+J on any job page" onChange={(e) => setUrl(e.target.value)} />
        <button type="submit" className="btn" disabled={pending || !url.trim()}>{pending ? "Reading…" : "Add"}</button>
      </div>
      {note && <p className={note.error ? "error" : "hint"} role={note.error ? "alert" : "status"}>{note.text}</p>}
    </form>
  );
}
