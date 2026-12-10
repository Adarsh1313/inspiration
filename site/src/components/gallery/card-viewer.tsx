"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import type { GalleryCard } from "@/lib/gallery";
import { SHELF_LABEL, SOURCE_LABEL } from "@/lib/source-labels";

type Props = { card: GalleryCard; from: DOMRect | null; onStep: (by: 1 | -1) => void; onClose: () => void };

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The card, large, above the wall. It grows from the tile it came from; arrows step, Esc closes. */
export function CardViewer({ card, from, onStep, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    dialog.current?.showModal();
    const el = panel.current;
    if (!el || !from || still()) return;
    const to = el.getBoundingClientRect();
    el.animate(
      [{ transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transformOrigin: "0 0", transform: "none" }],
      { duration: parseFloat(token("--dur-enter")) || 220, easing: token("--ease-out") || "ease-out" },
    );
  }, []); // only on open

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onStep(1);
      else if (e.key === "ArrowLeft") onStep(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onStep]);

  const title = card.title || card.slug;
  return (
    <dialog ref={dialog} className="viewer" aria-label={title} onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div ref={panel} className="viewer-panel">
        <div className="viewer-body" key={card.slug}>
          <div className="viewer-media">
            {card.previewUrl ? (
              <video src={card.previewUrl} poster={card.posterUrl ?? undefined} controls muted loop playsInline preload="none" />
            ) : card.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.posterUrl} alt="" />
            ) : (
              <span className="hint">No preview yet</span>
            )}
          </div>
          <div className="viewer-text">
            <h2 className="drawer-title">{title}</h2>
            <p className="row-meta">{SHELF_LABEL[card.shelf]} · {SOURCE_LABEL[card.source_type]}</p>
            {card.summary && <p>{card.summary}</p>}
          </div>
        </div>
        <div className="viewer-bar">
          <button type="button" className="icon-btn" aria-label="Previous card" data-tip="Previous (←)" onClick={() => onStep(-1)}><ChevronLeft size={16} strokeWidth={1.5} /></button>
          <button type="button" className="icon-btn" aria-label="Next card" data-tip="Next (→)" onClick={() => onStep(1)}><ChevronRight size={16} strokeWidth={1.5} /></button>
          <Link className="btn secondary viewer-end" href={`/r/${card.slug}`}>Card page</Link>
          {card.source_url && (
            <a className="btn" href={card.source_url} target="_blank" rel="noopener noreferrer">Open source <ExternalLink size={14} strokeWidth={1.5} aria-hidden /></a>
          )}
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}><X size={16} strokeWidth={1.5} /></button>
        </div>
      </div>
    </dialog>
  );
}
