"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";

/** [done, flash]: flash() shows the confirmation for 1.4s; calling again restarts it. */
export function useConfirm() {
  const [n, setN] = useState(0);
  const [done, setDone] = useState(false);
  const flash = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => {
    if (!n) return;
    setDone(true);
    const t = setTimeout(() => setDone(false), 1400);
    return () => clearTimeout(t);
  }, [n]);
  return [done, flash] as const;
}

/** An action's label becomes a tick and a word. */
export function Confirm({ done, word, children }: { done: boolean; word: string; children: ReactNode }) {
  return done ? (
    <span className="confirm" role="status"><Check className="confirm-tick" size={16} strokeWidth={1.5} aria-hidden />{word}</span>
  ) : (
    <>{children}</>
  );
}

/** Flash once when `when` turns true after having been false (e.g. a queued action finishing). */
export function useFlashAfter(busy: boolean, ok: boolean, flash: () => void) {
  const was = useRef(busy);
  useEffect(() => {
    if (was.current && !busy && ok) flash();
    was.current = busy;
  }, [busy, ok, flash]);
}
