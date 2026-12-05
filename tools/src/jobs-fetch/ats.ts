// Normalise the public job-board JSON of Greenhouse, Lever and Ashby into RawJob. Pure: pass the parsed JSON in.
import { htmlToText } from "../../../site/src/lib/jobs/job-html";
import type { RawJob } from "./types";

const day = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  const d = typeof v === "number" ? new Date(v) : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const unescapeHtml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

type Ctx = { slug: string; company: string; size?: number | null; yc?: boolean };

export function fromGreenhouse(json: any, c: Ctx): RawJob[] {
  return (Array.isArray(json?.jobs) ? json.jobs : []).map((j: any) => ({
    source: "greenhouse", ats_id: String(j.id), slug: c.slug, company: c.company, title: str(j.title), url: str(j.absolute_url),
    posted_on: day(j.first_published) ?? day(j.updated_at), location: str(j.location?.name), remote: /remote/i.test(str(j.location?.name)) || null,
    jd_text: htmlToText(unescapeHtml(str(j.content))), board_years: null, company_size: c.size ?? null, yc: !!c.yc,
  }));
}

export function fromLever(json: any, c: Ctx): RawJob[] {
  return (Array.isArray(json) ? json : []).map((j: any) => ({
    source: "lever", ats_id: String(j.id), slug: c.slug, company: c.company, title: str(j.text), url: str(j.hostedUrl),
    posted_on: day(j.createdAt), location: str(j.categories?.location), remote: j.workplaceType ? j.workplaceType === "remote" : /remote/i.test(str(j.categories?.location)) || null,
    jd_text: str(j.descriptionPlain) || htmlToText(str(j.description)), board_years: null, company_size: c.size ?? null, yc: !!c.yc,
  }));
}

export function fromAshby(json: any, c: Ctx): RawJob[] {
  return (Array.isArray(json?.jobs) ? json.jobs : []).map((j: any) => ({
    source: "ashby", ats_id: String(j.id), slug: c.slug, company: c.company, title: str(j.title), url: str(j.jobUrl) || str(j.applyUrl),
    posted_on: day(j.publishedAt) ?? day(j.publishedDate), location: [str(j.location), str(j.address?.postalAddress?.addressCountry)].filter(Boolean).join(", "),
    remote: typeof j.isRemote === "boolean" ? j.isRemote : null,
    jd_text: str(j.descriptionPlain) || htmlToText(str(j.descriptionHtml)), board_years: null, company_size: c.size ?? null, yc: !!c.yc,
  }));
}

export const ATS_URL = {
  greenhouse: (slug: string) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
  lever: (slug: string) => `https://api.lever.co/v0/postings/${slug}?mode=json`,
  ashby: (slug: string) => `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
} as const;
export type Ats = keyof typeof ATS_URL;
export const PARSE: Record<Ats, (json: unknown, c: Ctx) => RawJob[]> = { greenhouse: fromGreenhouse, lever: fromLever, ashby: fromAshby };
