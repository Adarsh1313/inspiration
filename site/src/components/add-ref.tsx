"use client";

import { useState } from "react";
import { PasteBar } from "@/components/paste-bar";

/** "+ Add" opens the paste box; closed by default so the gallery leads with previews. */
export function AddRef() {
  const [open, setOpen] = useState(false);
  return (
    <div className="addref">
      <button type="button" className="btn secondary bar-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Close" : "+ Add"}</button>
      {open && <PasteBar />}
    </div>
  );
}
