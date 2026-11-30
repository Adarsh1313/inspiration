// Server-side: decide whether a pasted link can become a watch item.
import { assertPublicUrl, normalise } from "@hub/capture";
import type { WatchSource } from "./notes";

export type AcceptedLink = { ok: true; url: string; key: string; source: WatchSource };
export type RefusedLink = { ok: false; message: string };

export const REFUSAL = "Paste a YouTube or X link.";

export const PAGE_REFUSAL = "That page can't be saved.";

/**
 * YouTube videos and X posts. With `pages` (the hub extension), any other public http(s) page too, as a `page`.
 * X profiles, private-network hosts and junk are refused.
 */
export function acceptLink(raw: string, opts: { pages?: boolean } = {}): AcceptedLink | RefusedLink {
  const refusal = opts.pages ? PAGE_REFUSAL : REFUSAL;
  let n;
  try {
    n = normalise(raw);
  } catch {
    return { ok: false, message: refusal };
  }
  if (n.sourceType === "youtube") return { ok: true, url: n.canonicalUrl, key: n.canonicalKey, source: "youtube" };
  if (n.sourceType === "x-post") {
    if (n.canonicalKey.startsWith("x:")) return { ok: true, url: n.canonicalUrl, key: n.canonicalKey, source: "x-post" };
    return { ok: false, message: refusal };
  }
  if (!opts.pages) return { ok: false, message: REFUSAL };
  try {
    assertPublicUrl(n.canonicalUrl);
  } catch {
    return { ok: false, message: PAGE_REFUSAL };
  }
  return { ok: true, url: n.canonicalUrl, key: n.canonicalKey, source: "page" };
}
