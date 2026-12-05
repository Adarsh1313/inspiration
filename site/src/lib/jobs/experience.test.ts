import { describe, expect, it } from "vitest";
import { bucketFor, fromJd, fromTitle, groupReview, needsLlm, parseYears, resolveExperience, yearsLabel } from "./experience";

describe("parseYears", () => {
  it("reads ranges, plus and fresher forms", () => {
    expect(parseYears("0-2 Yrs")).toEqual({ min: 0, max: 2 });
    expect(parseYears("1–3 years")).toEqual({ min: 1, max: 3 });
    expect(parseYears("3+ years")).toEqual({ min: 3, max: null });
    expect(parseYears("Fresher")).toEqual({ min: 0, max: 0 });
    expect(parseYears("at least 5 years")).toEqual({ min: 5, max: null });
    expect(parseYears("2 years")).toEqual({ min: 2, max: 2 });
    expect(parseYears("Any (new grads ok)")).toMatchObject({ min: 0 });
    expect(parseYears("nothing here")).toBeNull();
    expect(parseYears("")).toBeNull();
  });
});

describe("fromJd", () => {
  it("returns the sentence it used", () => {
    const jd = "We are a team of 20. We were founded 5 years ago. You have 1-2 years of experience in product management or analytics.";
    const r = fromJd(jd);
    expect(r?.min).toBe(1);
    expect(r?.max).toBe(2);
    expect(r?.evidence).toContain("1-2 years of experience");
  });
  it("ignores years that are not about experience", () => {
    expect(fromJd("We were founded 5 years ago and love tea.")).toBeNull();
  });
  it("accepts a fresher line", () => {
    expect(fromJd("Freshers are welcome to apply.")?.min).toBe(0);
  });
});

describe("resolveExperience order", () => {
  it("prefers the board field over the JD", () => {
    const r = resolveExperience({ title: "Senior PM", boardField: "0-2 Yrs", jd: "5+ years of experience required" });
    expect(r.source).toBe("board");
    expect(r.bucket).toBe("junior");
  });
  it("uses the JD regex next", () => {
    const r = resolveExperience({ title: "Associate PM", jd: "Requirements: 4+ years of experience in SaaS." });
    expect(r.source).toBe("jd");
    expect(r.bucket).toBe("senior");
    expect(r.evidence).toContain("4+ years");
  });
  it("uses Haiku's answer when the first two find nothing", () => {
    const r = resolveExperience({ title: "Product Analyst", jd: "x".repeat(200), llm: { min: 1, max: 2, quote: "a year or two in analytics" } });
    expect(r.source).toBe("llm");
    expect(r.bucket).toBe("junior");
  });
  it("falls back to title words, then to unknown", () => {
    expect(resolveExperience({ title: "Senior Product Manager" })).toMatchObject({ source: "title", bucket: "senior" });
    expect(resolveExperience({ title: "Product Analyst" })).toMatchObject({ source: "none", bucket: "unknown" });
  });
  it("needsLlm only when board and JD regex found nothing and there is a JD", () => {
    expect(needsLlm({ jd: "y".repeat(200) })).toBe(true);
    expect(needsLlm({ jd: "y".repeat(200), boardField: "1 yr" })).toBe(false);
    expect(needsLlm({ jd: "short" })).toBe(false);
  });
});

describe("helpers", () => {
  it("buckets by the bottom of the range", () => {
    expect(bucketFor(0)).toBe("junior");
    expect(bucketFor(2)).toBe("junior");
    expect(bucketFor(3)).toBe("senior");
    expect(bucketFor(null)).toBe("unknown");
  });
  it("detects senior title words", () => {
    expect(fromTitle("Lead Product Manager")).not.toBeNull();
    expect(fromTitle("Associate Product Manager")).toBeNull();
  });
  it("labels years", () => {
    expect(yearsLabel(0, 2)).toBe("0–2 yrs");
    expect(yearsLabel(3, null)).toBe("3+ yrs");
    expect(yearsLabel(0, 0)).toBe("Freshers");
    expect(yearsLabel(null, null)).toBe("");
  });
  it("groups the review list, newest first, null bucket as unknown", () => {
    const g = groupReview([
      { id: 1, exp_bucket: "junior" as const, found_at: "2026-12-01" },
      { id: 2, exp_bucket: null, found_at: "2026-12-03" },
      { id: 3, exp_bucket: "senior" as const, found_at: "2026-12-02" },
      { id: 4, exp_bucket: "junior" as const, found_at: "2026-12-04" },
    ]);
    expect(g.junior.map((r) => r.id)).toEqual([4, 1]);
    expect(g.unknown.map((r) => r.id)).toEqual([2]);
    expect(g.senior.map((r) => r.id)).toEqual([3]);
  });
});
