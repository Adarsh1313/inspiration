"use client";

import { useCallback, useState } from "react";
import type { GalleryCard } from "@/lib/gallery";
import { CardTile } from "./card-tile";
import { CardViewer } from "./card-viewer";

/** Masonry wall plus the viewer it opens into. */
export function CardWall({ cards }: { cards: GalleryCard[] }) {
  const [open, setOpen] = useState<{ slug: string; from: DOMRect } | null>(null);
  const at = open ? cards.findIndex((c) => c.slug === open.slug) : -1;
  const step = useCallback(
    (by: 1 | -1) => setOpen((o) => o && { ...o, slug: cards[(cards.findIndex((c) => c.slug === o.slug) + by + cards.length) % cards.length]?.slug ?? o.slug }),
    [cards],
  );
  const close = useCallback(() => setOpen(null), []);
  return (
    <>
      <div className="wallgrid">
        {cards.map((c, i) => <CardTile key={c.slug} card={c} priority={i < 4} onOpen={(from) => setOpen({ slug: c.slug, from })} />)}
      </div>
      {open && at >= 0 && <CardViewer card={cards[at]} from={open.from} onStep={step} onClose={close} />}
    </>
  );
}
