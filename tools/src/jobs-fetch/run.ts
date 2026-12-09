// Orchestrator: fetch from free sources, apply rules in code, ask Haiku only for the experience of survivors, write to the hub.
import type pg from "pg";
import { companyKey, roleKey } from "../../../site/src/lib/jobs/pipeline";
import { needsLlm, resolveExperience, type Experience } from "../../../site/src/lib/jobs/experience";
import { askHaiku } from "../haiku";
import { PARSE, ATS_URL, type Ats } from "./ats";
import { loadCache, loadYcCompanies, probe, saveCache, type Company } from "./companies";
import { fetchText, pool } from "./http";
import { dedupe, emptyFunnel, judge, uncheckedReason, type Funnel } from "./rules";
import type { RawJob } from "./types";
import { parseYcPage } from "./yc";

export type Options = { dryRun?: boolean; limit?: number; runId?: string | null; extra?: (log: (s: string) => void) => Promise<{ source: string; jobs: RawJob[]; note?: string }[]> };
const HAIKU_CAP = 40;
const YC_ROLES = ["product-manager", "operations", "business-development-manager"];

type Sourced = { source: string; jobs: RawJob[]; note: string };

export async function gather(opts: Options, log: (s: string) => void): Promise<Sourced[]> {
  const out: Sourced[] = [];
  const now = new Date();
  let companies: Company[] = [];
  try {
    companies = await loadYcCompanies();
  } catch (e) {
    log(`yc-oss list failed: ${e instanceof Error ? e.message : e}`);
  }
  // Probe at most 120 uncached companies per run so the first run stays polite; the cache grows run by run.
  const cache = loadCache();
  const todo = companies.filter((c) => !cache[c.slug]).sort((a, b) => Number(b.india) - Number(a.india)).slice(0, opts.limit ?? 120);
  await pool(todo, 6, (c) => probe(c, cache, now));
  saveCache(cache);
  const live = companies.filter((c) => cache[c.slug] && cache[c.slug].ats !== "none");
  const byAts: Record<Ats, RawJob[]> = { greenhouse: [], lever: [], ashby: [] };
  await pool(live, 6, async (c) => {
    const hit = cache[c.slug];
    const ats = hit.ats as Ats;
    try {
      const json = JSON.parse(await fetchText(ATS_URL[ats](hit.slug)));
      byAts[ats].push(...PARSE[ats](json, { slug: hit.slug, company: c.name, size: c.size, yc: true }));
    } catch {
      /* one broken board must not stop the run */
    }
  });
  for (const ats of ["greenhouse", "lever", "ashby"] as Ats[]) out.push({ source: ats, jobs: byAts[ats], note: `${live.filter((c) => cache[c.slug].ats === ats).length} boards` });
  const yc: RawJob[] = [];
  for (const role of YC_ROLES) {
    try {
      yc.push(...parseYcPage(await fetchText(`https://www.ycombinator.com/jobs/role/${role}`)));
    } catch (e) {
      log(`yc ${role}: ${e instanceof Error ? e.message : e}`);
    }
  }
  out.push({ source: "yc", jobs: yc, note: "board gives only a rough age (about 2 months)" });
  if (opts.extra) for (const x of await opts.extra(log)) out.push({ source: x.source, jobs: x.jobs, note: x.note ?? "" });
  return out;
}

async function haikuYears(jobs: RawJob[]): Promise<Map<string, { min: number; max: number | null; quote: string }>> {
  const res = new Map<string, { min: number; max: number | null; quote: string }>();
  if (!jobs.length) return res;
  const prompt = `For each numbered job description, say the minimum years of experience it asks for and quote the sentence. Reply JSON only: [{"i":0,"min":2,"max":4,"quote":"..."}]. Use min -1 when it does not say.\n\n${jobs.map((j, i) => `#${i} ${j.title}\n${j.jd_text.slice(0, 1500)}`).join("\n\n")}`;
  try {
    const m = (await askHaiku(prompt)).match(/\[[\s\S]*\]/);
    for (const r of m ? JSON.parse(m[0]) : []) if (typeof r.i === "number" && typeof r.min === "number" && r.min >= 0 && jobs[r.i]) res.set(jobs[r.i].url, { min: r.min, max: typeof r.max === "number" ? r.max : null, quote: String(r.quote ?? "").slice(0, 240) });
  } catch {
    /* no Haiku (limit or offline): those roles fall back to title words or unknown */
  }
  return res;
}

async function companyId(client: pg.Client, j: RawJob): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into public.companies (name, name_key, sources, yc) values ($1,$2,array[$3],$4)
     on conflict (name_key) do update set sources = (select array(select distinct unnest(companies.sources || array[$3]))), yc = companies.yc or excluded.yc returning id`,
    [j.company, companyKey(j.company), j.source, j.yc],
  );
  return rows[0].id;
}

export async function fetchJobs(client: pg.Client, opts: Options = {}, log: (s: string) => void = console.log): Promise<string> {
  const now = new Date();
  const sources = await gather(opts, log);
  const { rows: known } = await client.query<{ canonical_key: string }>("select canonical_key from public.job_postings");
  const knownKeys = new Set(known.map((k) => k.canonical_key));
  const { rows: knownLinks } = await client.query<{ url: string }>("select url from public.unchecked_links");
  const seenLinks = new Set(knownLinks.map((k) => k.url));

  type Kept = { job: RawJob; exp: Experience | null; flags: string[] };
  const funnels = new Map<string, Funnel & { note: string }>();
  const kept: Kept[] = [];
  const unchecked: { job: RawJob; reason: string }[] = [];

  for (const s of sources) {
    const f = { ...emptyFunnel(), note: s.note };
    const why: Record<string, number> = {};
    funnels.set(s.source, f);
    for (const j of dedupe(s.jobs)) {
      f.seen++;
      if (j.jd_text.trim() || j.board_years) f.opened++;
      else f.blocked++;
      if (j.posted_on) f.has_date++;
      const v = judge(j, now);
      const u = uncheckedReason(j, v);
      if (u && j.url) unchecked.push({ job: j, reason: u });
      if (!v.keep) {
        why[v.reason] = (why[v.reason] ?? 0) + 1;
        continue;
      }
      if (knownKeys.has(`role:${roleKey(j.company, j.title)}`)) continue;
      f.passed++;
      kept.push({ job: j, exp: null, flags: v.flags });
    }
    const dropped = Object.entries(why).map(([r, n]) => `${r} ${n}`).join(", ");
    if (dropped) f.note = f.note ? `${f.note}; dropped: ${dropped}` : `dropped: ${dropped}`;
  }

  const need = kept.filter((k) => needsLlm({ boardField: k.job.board_years ?? undefined, jd: k.job.jd_text })).slice(0, HAIKU_CAP);
  const llm = opts.dryRun ? new Map() : await haikuYears(need.map((k) => k.job));
  for (const k of kept) {
    k.exp = resolveExperience({ title: k.job.title, boardField: k.job.board_years ?? undefined, jd: k.job.jd_text, llm: llm.get(k.job.url) });
    const f = funnels.get(k.job.source)!;
    if (k.exp.source !== "none" && k.exp.source !== "title") f.has_experience++;
  }

  let added = 0;
  if (!opts.dryRun) {
    for (const k of kept) {
      const j = k.job;
      const key = `role:${roleKey(j.company, j.title)}`;
      if (knownKeys.has(key)) continue;
      knownKeys.add(key);
      const cid = await companyId(client, j);
      const e = k.exp!;
      await client.query(
        `insert into public.job_postings (canonical_key, company, company_id, role, source_url, source, fit, fit_note, jd_text, years_asked, triage, stage, years_min, years_max, exp_evidence, exp_source, exp_bucket, posted_on)
         values ($1,$2,$3,$4,$5,$6,'medium',$7,$8,$9,'new','people',$10,$11,$12,$13,$14,$15) on conflict (canonical_key) do nothing`,
        [key, j.company, cid, j.title, j.url, j.source, `Fetched from ${j.source}${[...k.flags, ...(e.source === "none" ? ["experience unknown"] : [])].map((x) => ` · ${x}`).join("")}`, j.jd_text.slice(0, 20000) || null, j.board_years, e.min, e.max, e.evidence, e.source, e.bucket, j.posted_on],
      );
      added++;
    }
    for (const u of unchecked) {
      if (seenLinks.has(u.job.url)) continue;
      seenLinks.add(u.job.url);
      await client.query("insert into public.unchecked_links (url, title, company, source, reason) values ($1,$2,$3,$4,$5) on conflict (url) do nothing", [u.job.url, u.job.title, u.job.company, u.job.source, u.reason]);
    }
    for (const [source, f] of funnels) {
      await client.query(
        "insert into public.source_runs (run_id, source, seen, opened, blocked, has_date, has_experience, passed, shortlisted, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9)",
        [opts.runId ?? null, source, f.seen, f.opened, f.blocked, f.has_date, f.has_experience, f.passed, f.note],
      );
    }
  }
  const lines = [...funnels].map(([s, f]) => `${s}: seen ${f.seen}, opened ${f.opened}, blocked ${f.blocked}, dated ${f.has_date}, with experience ${f.has_experience}, passed ${f.passed}. ${f.note}`);
  lines.push(`${opts.dryRun ? "Would add" : "Added"} ${opts.dryRun ? kept.length : added} roles (seen ${[...funnels.values()].reduce((n, f) => n + f.seen, 0)}, kept ${[...funnels.values()].reduce((n, f) => n + f.passed, 0)}); ${unchecked.length} links to the unchecked lane.`);
  return lines.join("\n");
}
