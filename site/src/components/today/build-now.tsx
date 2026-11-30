"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buildNow } from "@/app/(app)/today/actions";

export function BuildNowButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn secondary bar-btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await buildNow();
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
      >
        {pending ? "Building…" : "Build now"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
