"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buildNow } from "@/app/(app)/today/actions";
import { Confirm, useConfirm } from "@/components/ui/confirm";

export function BuildNowButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [built, flash] = useConfirm();
  return (
    <>
      {error && <span className="error" role="alert">{error}</span>}
      <button
        type="button"
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await buildNow();
            setError(r.ok ? null : r.error);
            if (r.ok) {
              flash();
              router.refresh();
            }
          })
        }
      >
        <Confirm done={built} word="Built">{pending ? "Building…" : "Build now"}</Confirm>
      </button>
    </>
  );
}
