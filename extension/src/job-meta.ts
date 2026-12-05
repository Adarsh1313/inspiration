// Reads a job posting from the page it runs in. Self-contained so it can be injected with chrome.scripting.
export type JobMeta = { url: string; role: string; company: string; jd_text: string; years_text?: string; posted_on?: string };

export function readJob(): JobMeta {
  const pick = (...sels: string[]) => {
    for (const s of sels) {
      const t = document.querySelector<HTMLElement>(s)?.innerText?.trim();
      if (t) return t;
    }
    return "";
  };
  const meta = (sel: string) => document.querySelector(sel)?.getAttribute("content")?.trim() ?? "";
  // JobPosting JSON-LD, when the page has it, is the most reliable source.
  let ld: { title?: string; hiringOrganization?: { name?: string }; description?: string; datePosted?: string; experienceRequirements?: string | { monthsOfExperience?: number | string } } | null = null;
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(s.textContent ?? "");
      const items = Array.isArray(j) ? j : [j, ...(Array.isArray(j?.["@graph"]) ? j["@graph"] : [])];
      ld = items.find((x: { "@type"?: string }) => x?.["@type"] === "JobPosting") ?? ld;
    } catch {
      // not JSON
    }
  }
  const strip = (html: string) => {
    const d = document.createElement("div");
    d.innerHTML = html;
    return d.innerText.trim();
  };
  const role =
    ld?.title ||
    pick(".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", "h1") ||
    meta('meta[property="og:title"]') ||
    document.title;
  const company =
    ld?.hiringOrganization?.name ||
    pick(".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name") ||
    meta('meta[property="og:site_name"]');
  const jd = ld?.description ? strip(ld.description) : pick("#job-details", ".jobs-description__content", ".jobs-description", "[class*='job-description']", "main", "article");
  // LinkedIn's search pages show a job in a pane; link to the job itself.
  const id = new URLSearchParams(location.search).get("currentJobId");
  const url = location.hostname.endsWith("linkedin.com") && id ? `https://www.linkedin.com/jobs/view/${id}/` : location.href;
  const exp = ld?.experienceRequirements;
  const months = typeof exp === "object" && exp ? Number(exp.monthsOfExperience) : NaN;
  const years_text = typeof exp === "string" ? exp : Number.isFinite(months) ? (months % 12 === 0 ? `${months / 12} years` : `${months} months`) : undefined;
  const posted_on = typeof ld?.datePosted === "string" ? ld.datePosted.slice(0, 10) : undefined;
  return { url, role: role.slice(0, 160), company: company.slice(0, 120), jd_text: jd.slice(0, 20000), ...(years_text ? { years_text } : {}), ...(posted_on ? { posted_on } : {}) };
}
