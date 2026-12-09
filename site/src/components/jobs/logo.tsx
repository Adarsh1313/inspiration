"use client";

import { useEffect, useRef, useState } from "react";

/** Company logo from its domain's favicon. The first letter always sits underneath, so a missing or failed icon never leaves an empty box. */
export function Logo({ name, domain }: { name: string | null; domain: string | null }) {
  const [ok, setOk] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const letter = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  // A server-rendered <img> can finish (or fail) before React attaches onLoad, so read its state on mount.
  useEffect(() => {
    const el = img.current;
    if (el?.complete) setOk(el.naturalWidth > 16);
  }, []);
  return (
    <span className="logo" aria-hidden>
      <span className="logo-letter">{letter}</span>
      {domain && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} className="logo-img" data-ok={ok} src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`} alt="" loading="lazy" onLoad={(e) => setOk(e.currentTarget.naturalWidth > 16)} onError={() => setOk(false)} />
      )}
    </span>
  );
}
