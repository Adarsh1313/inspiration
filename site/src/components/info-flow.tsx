"use client";

import { useState } from "react";
import { Info } from "lucide-react";

/** Small ⓘ beside a page title. Hover, focus or tap opens the page's how-it-works diagram. */
export function InfoFlow({ page, label }: { page: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="infoflow" onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}>
      <button type="button" className="icon-btn" aria-label={`How ${label} works`} aria-expanded={open} onClick={() => setOpen((v) => !v)} onBlur={() => setOpen(false)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)} onFocus={() => setOpen(true)}>
        <Info size={16} strokeWidth={1.5} />
      </button>
      {open && (
        <span className="infoflow-pop" role="tooltip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/how-it-works/${page}.svg`} alt={`How ${label} works`} />
        </span>
      )}
    </span>
  );
}
