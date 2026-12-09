import { describe, expect, it } from "vitest";
import { fromAshby, fromGreenhouse, fromLever } from "./ats";
import { dedupe, judge, uncheckedReason } from "./rules";
import { parseYcPage, relativeDay } from "./yc";
import type { RawJob } from "./types";

const now = new Date("2026-12-05T10:00:00Z");
const job = (o: Partial<RawJob> = {}): RawJob => ({ source: "greenhouse", ats_id: "1", slug: "acme", company: "Acme", title: "Associate Product Manager", url: "https://x/1", posted_on: "2026-12-03", location: "Bengaluru, India", remote: null, jd_text: "Own the roadmap", board_years: null, company_size: 80, yc: false, ...o });

describe("ATS normalisers", () => {
  it("greenhouse: first_published beats updated_at, content is unescaped", () => {
    const [j] = fromGreenhouse({ jobs: [{ id: 7, title: "APM", absolute_url: "https://boards.greenhouse.io/a/jobs/7", first_published: "2026-12-02T08:00:00Z", updated_at: "2026-12-04T00:00:00Z", location: { name: "Mumbai" }, content: "&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;" }] }, { slug: "a", company: "A" });
    expect(j).toMatchObject({ source: "greenhouse", ats_id: "7", posted_on: "2026-12-02", location: "Mumbai", jd_text: "Hi & bye" });
  });
  it("lever: createdAt ms", () => {
    const [j] = fromLever([{ id: "x", text: "Founder's Office", hostedUrl: "https://jobs.lever.co/a/x", createdAt: Date.parse("2026-12-01T00:00:00Z"), categories: { location: "Remote - India" }, descriptionPlain: "Do things" }], { slug: "a", company: "A" });
    expect(j).toMatchObject({ posted_on: "2026-12-01", remote: true, jd_text: "Do things" });
  });
  it("ashby: publishedAt and country", () => {
    const [j] = fromAshby({ jobs: [{ id: "u", title: "Product Analyst", jobUrl: "https://jobs.ashbyhq.com/a/u", publishedAt: "2026-12-04T10:00:00Z", location: "Pune", isRemote: false, descriptionPlain: "Analyse" }] }, { slug: "a", company: "A" });
    expect(j).toMatchObject({ posted_on: "2026-12-04", location: "Pune", remote: false });
    expect(fromAshby(null, { slug: "a", company: "A" })).toEqual([]);
  });
});

describe("parseYcPage", () => {
  it("reads props.jobPostings out of data-page", () => {
    const page = JSON.stringify({ props: { jobPostings: [{ id: 1, title: "Associate PM", url: "/companies/x/jobs/1", companyName: "X", companySlug: "x", minExperience: 0, location: "Bengaluru" }] } }).replace(/"/g, "&quot;");
    const [j] = parseYcPage(`<div id="app" data-page="${page}"></div>`);
    expect(j).toMatchObject({ source: "yc", company: "X", url: "https://www.ycombinator.com/companies/x/jobs/1", board_years: "0+ years", yc: true, posted_on: null });
    expect(parseYcPage("<html></html>")).toEqual([]);
  });
  it("turns the board's rough age into a date", () => {
    expect(relativeDay("27 days", now)).toBe("2026-11-08");
    expect(relativeDay("about 2 months", now)).toBe("2026-10-06");
    expect(relativeDay("3 weeks", now)).toBe("2026-11-14");
    expect(relativeDay("2 hours", now)).toBe("2026-12-05");
    expect(relativeDay("whenever", now)).toBeNull();
  });
});

describe("judge", () => {
  it("keeps a recent India product role", () => expect(judge(job(), now)).toEqual({ keep: true, flags: [] }));
  it("flags unknown size but keeps", () => expect(judge(job({ company_size: null }), now)).toEqual({ keep: true, flags: ["size unknown"] }));
  it("drops old, undated, non-India, wrong family and big companies", () => {
    expect(judge(job({ posted_on: "2026-11-20" }), now)).toEqual({ keep: false, reason: "old" });
    expect(judge(job({ posted_on: null }), now)).toEqual({ keep: false, reason: "no-date" });
    expect(judge(job({ location: "Berlin" }), now)).toEqual({ keep: false, reason: "location" });
    expect(judge(job({ title: "Backend Engineer" }), now)).toEqual({ keep: false, reason: "title" });
    expect(judge(job({ company_size: 5000 }), now)).toEqual({ keep: false, reason: "size" });
  });
  it("remote counts when the JD says India", () => expect(judge(job({ location: "Remote", remote: true, jd_text: "Open to candidates across India." }), now).keep).toBe(true));
  it("lets senior titles through so experience can bucket them", () => expect(judge(job({ title: "Senior Product Manager" }), now).keep).toBe(true));
});

describe("dedupe and unchecked routing", () => {
  it("drops repeated (source, slug, id)", () => expect(dedupe([job(), job(), job({ ats_id: "2" })])).toHaveLength(2));
  it("routes undated and description-less jobs to the unchecked lane", () => {
    expect(uncheckedReason(job({ posted_on: null }), { keep: false, reason: "no-date" })).toBe("no-date");
    expect(uncheckedReason(job({ jd_text: "" }), { keep: true, flags: [] })).toBe("no-jd");
    expect(uncheckedReason(job(), { keep: true, flags: [] })).toBeNull();
  });
});

describe("PM-family titles", () => {
  it.each(["Product Manager", "Associate Product Manager", "Technical Program Manager", "Business Operations Associate", "BizOps Lead", "GTM Manager", "Growth Manager", "Strategy & Operations", "Chief of Staff"])("keeps %s", (title) => {
    expect(judge(job({ title }), now).keep).toBe(true);
  });
  it.each(["Software Engineer", "Account Executive", "Product Designer", "Data Scientist"])("drops %s", (title) => {
    expect(judge(job({ title }), now)).toEqual({ keep: false, reason: "title" });
  });
  it("passes a role with no experience stated", () => {
    expect(judge(job({ board_years: null, jd_text: "Own the roadmap" }), now).keep).toBe(true);
  });
});
