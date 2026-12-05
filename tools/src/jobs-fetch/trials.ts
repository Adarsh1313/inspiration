// Trial sources: JobSpy (LinkedIn, Naukri) and Cutshort. Kept only if they give a usable date; otherwise their links go to the unchecked lane.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { repoRoot } from "../env";
import { fetchText } from "./http";
import type { RawJob } from "./types";

const day = (v: unknown) => {
  const d = new Date(String(v ?? ""));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** JobSpy rows -> RawJob. A row with no description stays in (the rules route it to unchecked links). */
export function fromJobSpy(rows: unknown): RawJob[] {
  return (Array.isArray(rows) ? rows : [])
    .filter((r: any) => r?.title && r?.job_url)
    .map((r: any) => ({
      source: String(r.site ?? "linkedin").toLowerCase(), ats_id: String(r.id ?? r.job_url), slug: "", company: String(r.company ?? ""), title: String(r.title), url: String(r.job_url),
      posted_on: day(r.date_posted), location: String(r.location ?? ""), remote: r.is_remote == null ? null : String(r.is_remote).toLowerCase() === "true",
      jd_text: String(r.description ?? ""), board_years: null, company_size: null, yc: false,
    }));
}

export function runJobSpy(log: (s: string) => void): RawJob[] {
  try {
    const out = execFileSync(process.platform === "win32" ? "python" : "python3", [join(repoRoot, "tools", "scripts", "jobspy_fetch.py")], { encoding: "utf8", timeout: 240_000, maxBuffer: 50 * 1024 * 1024 });
    return fromJobSpy(JSON.parse(out));
  } catch (e: any) {
    log(e?.status === 3 ? "jobspy: not installed (pip install python-jobspy). Skipped." : `jobspy: ${String(e?.message ?? e).split("\n")[0]}`);
    return [];
  }
}

/** Cutshort renders listings in the browser: the server HTML has no postings, so this yields nothing and says why. */
export function parseCutshort(html: string): { jobs: RawJob[]; note: string } {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return { jobs: [], note: "no __NEXT_DATA__ in the page" };
  let data: any;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return { jobs: [], note: "page data did not parse" };
  }
  const text = JSON.stringify(data);
  if (!/"(datePosted|postedOn|createdAt|publishedAt)"/.test(text) || !/"(minExperience|experience|yearsOfExperience)"/i.test(text)) return { jobs: [], note: "no date/experience in the page data; left out" };
  return { jobs: [], note: "date and experience present but the listing shape is not mapped yet" };
}

export async function runCutshort(log: (s: string) => void): Promise<{ jobs: RawJob[]; note: string }> {
  try {
    return parseCutshort(await fetchText("https://cutshort.io/jobs/product-manager-jobs-in-bangalore"));
  } catch (e) {
    log(`cutshort: ${e instanceof Error ? e.message : e}`);
    return { jobs: [], note: "could not open" };
  }
}
