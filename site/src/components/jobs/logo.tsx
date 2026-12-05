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

/** The domain a logo is drawn from: the company's domain, else its site's host. */
export function logoDomain(c: { domain: string | null; site: string | null } | undefined): string | null {
  if (!c) return null;
  if (c.domain) return c.domain;
  try {
    return c.site ? new URL(c.site).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}
