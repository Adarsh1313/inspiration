// Pure: read a job posting from a page's HTML (JSON-LD JobPosting first, Open Graph as a fallback). No I/O.
export type PageJob = {
  role: string;
  company: string;
  jd_text: string | null;
  /** Experience text the page states, e.g. "24 months" or "2 years". */
  years_text: string | null;
  posted_on: string | null;
  location: string | null;
};

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

/** HTML to readable text: block tags become line breaks, list items become bullets. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<\s*(script|style)[\s\S]*?<\/\s*\1\s*>/gi, "")
      .replace(/<\s*li[^>]*>/gi, "\n- ")
      .replace(/<\s*(br|\/p|\/div|\/h[1-6]|\/ul|\/ol|\/tr)\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function findJobPosting(node: unknown): Json | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const f = findJobPosting(n);
      if (f) return f;
    }
    return null;
  }
  if (!isObj(node)) return null;
  const t = node["@type"];
  if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return node;
  return findJobPosting(node["@graph"]);
}

function experience(v: unknown): string | null {
  if (typeof v === "string") return str(v);
  if (isObj(v)) {
    const m = v.monthsOfExperience;
    if (typeof m === "number" || typeof m === "string") {
      const months = Number(m);
      return Number.isFinite(months) ? (months % 12 === 0 ? `${months / 12} years` : `${months} months`) : null;
    }
  }
  return null;
}

function location(v: unknown): string | null {
  const first = Array.isArray(v) ? v[0] : v;
  if (!isObj(first)) return str(first);
  const a = first.address;
  if (isObj(a)) return [str(a.addressLocality), str(a.addressRegion), str(a.addressCountry)].filter(Boolean).join(", ") || null;
  return str(a);
}

/** The JSON-LD blocks in a page. Blocks that do not parse are skipped. */
export function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      out.push(JSON.parse(m[1].trim()));
    } catch {
      /* skip a broken block */
    }
  }
  return out;
}

/** The job a page describes, or null when it describes none. */
export function jobFromHtml(html: string, _url = ""): PageJob | null {
  const posting = findJobPosting(jsonLdBlocks(html));
  if (posting) {
    const org = posting.hiringOrganization;
    const company = isObj(org) ? str(org.name) : str(org);
    const role = str(posting.title);
    if (role && company) {
      const desc = str(posting.description);
      return {
        role: decode(role),
        company: decode(company),
        jd_text: desc ? htmlToText(desc) : null,
        years_text: experience(posting.experienceRequirements),
        posted_on: str(posting.datePosted)?.slice(0, 10) ?? null,
        location: location(posting.jobLocation),
      };
    }
  }
  // Fallback: Open Graph / <title> like "Associate PM at Increff" or "Associate PM - Increff | LinkedIn".
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  if (!og) return null;
  const title = decode(og).replace(/\s*[|·•]\s*(LinkedIn|Wellfound|Naukri|Instahyre|foundit|Cutshort|Indeed).*$/i, "").trim();
  const m = title.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i) ?? title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (!m) return null;
  const desc = html.match(/<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']*)["']/i)?.[1];
  return { role: m[1].trim(), company: m[2].trim(), jd_text: desc ? decode(desc) : null, years_text: null, posted_on: null, location: null };
}

/** Which board a job link belongs to, by host. Unknown hosts are "manual". */
export function sourceOfUrl(url: string): string {
  let h = "";
  try {
    h = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "manual";
  }
  if (h.includes("linkedin")) return "linkedin";
  if (h.includes("wellfound") || h.includes("angel.co")) return "wellfound";
  if (h.includes("naukri")) return "naukri";
  if (h.includes("ycombinator") || h.includes("workatastartup")) return "yc";
  if (h.includes("greenhouse")) return "greenhouse";
  if (h.includes("lever.co")) return "lever";
  if (h.includes("ashbyhq")) return "ashby";
  if (h.includes("cutshort")) return "cutshort";
  if (h.includes("foundit") || h.includes("monster")) return "foundit";
  if (h.includes("instahyre")) return "instahyre";
  if (h.includes("weekday")) return "weekday";
  return "manual";
}
