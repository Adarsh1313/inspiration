// Pure, server-safe: which domain a company logo is drawn from.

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
