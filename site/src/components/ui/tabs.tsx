"use client";

import Link from "next/link";
import { useSlider } from "./use-slider";
import { Count } from "./count";

export type Tab = { key: string; label: string; href?: string; count?: number; muted?: string };

/** The one tab row: a sliding amber underline. Give each tab an href (route tabs) or pass onSelect (local state). */
export function Tabs({ items, current, onSelect, label }: { items: Tab[]; current: string; onSelect?: (key: string) => void; label: string }) {
  const { ref, style, ready } = useSlider<HTMLElement>(`${current}:${items.length}`);
  return (
    <nav ref={ref} className="tabs" aria-label={label}>
      {items.map((t) => {
        const on = t.key === current;
        const body = (
          <>
            {t.label}
            {t.count != null && <span className="mono tab-count"><Count value={t.count} /></span>}
            {t.muted && <span className="visually-hidden"> ({t.muted})</span>}
          </>
        );
        const props = { className: "tab", "aria-current": on ? ("page" as const) : undefined, "data-muted": !!t.muted || undefined, "data-tip": t.muted };
        return t.href ? (
          <Link key={t.key} href={t.href} scroll={false} {...props}>{body}</Link>
        ) : (
          <button key={t.key} type="button" onClick={() => onSelect?.(t.key)} {...props}>{body}</button>
        );
      })}
      <span className="tabs-line" aria-hidden data-ready={ready} style={style} />
    </nav>
  );
}
