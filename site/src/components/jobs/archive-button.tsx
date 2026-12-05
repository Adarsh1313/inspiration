"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore } from "lucide-react";
import { archiveOutreach } from "@/app/(app)/jobs/cold-email/actions";

/** Hide a cold-email row but keep its history; the same button brings it back from the Archived view. */
export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const Icon = archived ? ArchiveRestore : Archive;
  return (
    <>
      <button
        type="button"
        className="link jarchive"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await archiveOutreach(id, !archived);
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
      >
        <Icon size={12} strokeWidth={1.5} aria-hidden /> {archived ? "Unarchive" : "Archive"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
