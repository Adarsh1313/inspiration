"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { setLoopStatus } from "@/app/(app)/loops/actions";
import { UndoBar } from "@/components/ui/undo-bar";
import type { Need, NeedKind } from "@/lib/today/needs";

const ACT: Record<NeedKind, string> = { reply: "Reply", draft: "Open draft", role: "Decide role", loop: "Open chat" };
const keyOf = (n: Need) => n.id ?? `${n.kind}:${n.text}`;

/** Needs you: large, one action a row. A loop can also be finished here, with Undo. */
export function NeedsList({ items }: { items: Need[] }) {
  const [gone, setGone] = useState<string[]>([]);
  const [undo, setUndo] = useState<{ id: string; title: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const clear = useCallback(() => setUndo(null), []);

  const set = (id: string, status: "closed" | "waiting") => {
    setGone((g) => (status === "closed" ? [...g, id] : g.filter((x) => x !== id)));
    start(async () => {
      const r = await setLoopStatus(id, status).catch(() => ({ ok: false as const, error: "That did not reach the server. Reload and try again." }));
      setError(r.ok ? null : r.error);
      if (!r.ok) setGone((g) => (status === "closed" ? g.filter((x) => x !== id) : [...g, id]));
    });
  };

  return (
    <>
      <ul className="rows needs">
        {items.map((n) => {
          const id = keyOf(n);
          const primary = n.href.startsWith("/") ? (
            <Link className="btn secondary" href={n.href}>{ACT[n.kind]}</Link>
          ) : (
            <a className="btn secondary" href={n.href} target="_blank" rel="noopener noreferrer">{ACT[n.kind]}</a>
          );
          return (
            <li key={id} className="collapse" data-gone={gone.includes(id)} inert={gone.includes(id)}>
              <div className="row-item" data-row>
                <p className="row-text row-title need-text">{n.text}</p>
                <div className="row-acts-end">
                  {n.kind === "loop" && n.id && (
                    <button type="button" className="btn" disabled={pending} onClick={() => { set(n.id!, "closed"); setUndo({ id: n.id!, title: n.text }); }}>Done</button>
                  )}
                  {primary}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      {undo && <UndoBar label="Loop closed" pending={pending} onDone={clear} onUndo={() => { set(undo.id, "waiting"); setUndo(null); }} />}
    </>
  );
}
