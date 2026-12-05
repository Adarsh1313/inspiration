import { describe, expect, it } from "vitest";

const now = new Date("2026-12-05T10:00:00Z");
import { cumulativeFunnel, joinMail, parseWindow, type CumJob } from "./funnel";

describe("cumulativeFunnel", () => {
  const job = (o: Partial<CumJob>): CumJob => ({ found_at: "2026-12-04T00:00:00Z", outreach_started_at: null, sent_at: null, reply_at: null, ...o });
  const counts = (jobs: CumJob[], w: Parameters<typeof cumulativeFunnel>[1] = 7) => cumulativeFunnel(jobs, w, now).map((s) => s.count);

  it("counts one set, step by step", () => {
    const jobs = [job({}), job({ outreach_started_at: "2026-12-04T01:00:00Z" }), job({ outreach_started_at: "x", sent_at: "2026-12-04T02:00:00Z" }), job({ outreach_started_at: "x", sent_at: "y", reply_at: "z" })];
    expect(counts(jobs)).toEqual([4, 3, 2, 1]);
    expect(cumulativeFunnel(jobs, 7, now).map((s) => s.label)).toEqual(["Found", "Outreach started", "Sent", "Replied"]);
  });
  it("a job with a sent email but no outreach_started_at still counts as started", () => {
    expect(counts([job({ sent_at: "2026-12-04T02:00:00Z" })])).toEqual([1, 1, 1, 0]);
  });
  it("a reply without a send is not counted as replied", () => {
    expect(counts([job({ reply_at: "2026-12-04T02:00:00Z" })])).toEqual([1, 1, 0, 0]);
  });
  it("respects window edges", () => {
    const edge = job({ found_at: new Date(now.getTime() - 7 * 86400000).toISOString() });
    const out = job({ found_at: new Date(now.getTime() - 7 * 86400000 - 1).toISOString() });
    expect(counts([edge, out], 7)[0]).toBe(1);
    expect(counts([edge, out], 15)[0]).toBe(2);
    expect(counts([job({ found_at: "2020-01-01T00:00:00Z" })], "all")[0]).toBe(1);
  });
  it("is monotone for random inputs", () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const maybe = () => (rnd() < 0.5 ? new Date(now.getTime() - rnd() * 40 * 86400000).toISOString() : null);
    for (let t = 0; t < 200; t++) {
      const jobs = Array.from({ length: Math.floor(rnd() * 30) }, () => job({ found_at: new Date(now.getTime() - rnd() * 40 * 86400000).toISOString(), outreach_started_at: maybe(), sent_at: maybe(), reply_at: maybe() }));
      for (const w of [7, 15, 30, "all"] as const) {
        const c = counts(jobs, w);
        for (let i = 1; i < c.length; i++) expect(c[i]).toBeLessThanOrEqual(c[i - 1]);
      }
    }
  });
  it("parses the window param", () => {
    expect([parseWindow("15"), parseWindow("30"), parseWindow("all"), parseWindow("9"), parseWindow(undefined)]).toEqual([15, 30, "all", 7, 7]);
  });
  it("joins earliest send and reply per job, skipping mail with no job", () => {
    const r = joinMail([{ id: "a", found_at: "f", outreach_started_at: null }], [
      { job_id: "a", sent_at: "2026-12-03", reply_at: null },
      { job_id: "a", sent_at: "2026-12-02", reply_at: "2026-12-04" },
      { job_id: null, sent_at: "2026-12-01", reply_at: "2026-12-01" },
    ]);
    expect(r[0]).toMatchObject({ sent_at: "2026-12-02", reply_at: "2026-12-04" });
  });
});
