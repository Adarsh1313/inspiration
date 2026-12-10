"use client";

import { useEffect } from "react";

/** Stays 6 seconds. Undo instead of "are you sure" for anything reversible. */
export function UndoBar({ label, onUndo, onDone, pending }: { label: string; onUndo: () => void; onDone: () => void; pending?: boolean }) {
  useEffect(() => {
    const t = setTimeout(onDone, 6000);
    return () => clearTimeout(t);
  }, [label, onDone]);
  return (
    <div className="undo-bar" role="status">
      <span>{label}</span>
      <button type="button" className="link" disabled={pending} onClick={onUndo}>Undo</button>
    </div>
  );
}
