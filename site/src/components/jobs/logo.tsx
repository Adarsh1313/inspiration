"use client";

import { useState } from "react";

/** Company logo from its domain's favicon; the first letter when there is no domain or the icon fails. */
export function Logo({ name, domain }: { name: string | null; domain: string | null }) {
  const [failed, setFailed] = useState(false);
  const letter = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  if (!domain || failed) return <span className="logo" aria-hidden>{letter}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="logo" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`} alt="" loading="lazy" onError={() => setFailed(true)} />
  );
}
