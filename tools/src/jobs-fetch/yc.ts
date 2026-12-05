// YC "Work at a Startup"-style job pages embed their data as JSON in a data-page attribute (Inertia).
import type { RawJob } from "./types";

const unescapeAttr = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

export function dataPageJson(html: string): any | null {
  const m = html.match(/data-page="([^"]+)"/);
  if (!m) return null;
  try {
    return JSON.parse(unescapeAttr(m[1]));
  } catch {
    return null;
  }
}

/** props.jobPostings -> RawJob. minExperience is the board's own field; the date is the board's, else null (first-seen is set by the orchestrator). */
export function parseYcPage(html: string): RawJob[] {
  const page = dataPageJson(html);
  const list: any[] = Array.isArray(page?.props?.jobPostings) ? page.props.jobPostings : [];
  return list
    .filter((j) => j && j.title && (j.url || j.applyUrl))
    .map((j) => {
      const url = String(j.url ?? j.applyUrl);
      const years = j.minExperience ?? j.min_experience ?? null;
      return {
        source: "yc",
        ats_id: String(j.id ?? url),
        slug: String(j.companySlug ?? j.company?.slug ?? ""),
        company: String(j.companyName ?? j.company?.name ?? ""),
        title: String(j.title),
        url: url.startsWith("http") ? url : `https://www.ycombinator.com${url}`,
        posted_on: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : j.lastActive ? new Date(j.lastActive).toISOString().slice(0, 10) : null,
        location: String(j.location ?? ""),
        remote: /remote/i.test(String(j.location ?? "")) || null,
        jd_text: "",
        board_years: years == null || years === "" ? null : /^\d+$/.test(String(years)) ? `${years}+ years` : String(years),
        company_size: typeof j.companyTeamSize === "number" ? j.companyTeamSize : null,
        yc: true,
      };
    });
}
