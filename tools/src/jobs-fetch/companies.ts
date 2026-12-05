// Company list from yc-oss (hiring now) and a cache of which ATS board each one uses. Free, no key.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { repoRoot } from "../env";
import { ATS_URL, type Ats } from "./ats";
import { fetchJson } from "./http";

export type Company = { name: string; slug: string; website: string | null; size: number | null; batch: string | null; india: boolean };
export type SlugHit = { ats: Ats | "none"; slug: string; checked: string };
const CACHE = join(repoRoot, "tools", ".cache", "slugs.json");
const RETRY_NONE_DAYS = 14;

export function loadCache(path = CACHE): Record<string, SlugHit> {
  try {
    return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  } catch {
    return {};
  }
}
export function saveCache(c: Record<string, SlugHit>, path = CACHE) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(c, null, 1));
}

/** yc-oss `hiring.json` rows -> Company. */
export function parseYcOss(json: unknown): Company[] {
  return (Array.isArray(json) ? json : [])
    .filter((c: any) => c?.name && c?.slug)
    .map((c: any) => ({
      name: String(c.name), slug: String(c.slug), website: c.website ? String(c.website) : null,
      size: typeof c.team_size === "number" ? c.team_size : null, batch: c.batch ? String(c.batch) : null,
      india: /india/i.test(`${c.all_locations ?? ""} ${(c.regions ?? []).join?.(" ") ?? ""}`),
    }));
}

/** Likely board slugs for a company: its yc slug, the name squashed, the domain label. */
export function slugCandidates(c: Company): string[] {
  const dom = c.website ? c.website.replace(/^https?:\/\/(www\.)?/, "").split(/[./]/)[0] : "";
  const squash = c.name.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "");
  return [...new Set([c.slug, squash, dom].map((s) => s.toLowerCase()).filter((s) => /^[a-z0-9][a-z0-9-]{1,40}$/.test(s)))];
}

export async function loadYcCompanies(): Promise<Company[]> {
  return parseYcOss(await fetchJson("https://yc-oss.github.io/api/companies/hiring.json"));
}

/** Find (and cache) the ATS for a company. Re-probes "none" after two weeks. */
export async function probe(c: Company, cache: Record<string, SlugHit>, now: Date): Promise<SlugHit> {
  const hit = cache[c.slug];
  if (hit && (hit.ats !== "none" || (now.getTime() - new Date(hit.checked).getTime()) / 86_400_000 < RETRY_NONE_DAYS)) return hit;
  for (const slug of slugCandidates(c)) {
    for (const ats of ["greenhouse", "lever", "ashby"] as Ats[]) {
      try {
        const j: any = await fetchJson(ATS_URL[ats](slug), { retries: 0 });
        const ok = ats === "lever" ? Array.isArray(j) : Array.isArray(j?.jobs);
        if (ok) return (cache[c.slug] = { ats, slug, checked: now.toISOString() });
      } catch {
        /* not on this board */
      }
    }
  }
  return (cache[c.slug] = { ats: "none", slug: c.slug, checked: now.toISOString() });
}
