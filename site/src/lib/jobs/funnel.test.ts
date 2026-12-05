import { describe, expect, it } from "vitest";
import { foundLine, funnelBands, todayTasks, type FunnelInput, type FunnelMail, type FunnelRole } from "./funnel";

const now = new Date("2026-12-05T10:00:00Z");
const role = (o: Partial<FunnelRole>): FunnelRole => ({ company: "Acme", triage: "new", stage: "people", exp_bucket: "junior", found_at: "2026-12-04T00:00:00Z", ...o });
const mail = (o: Partial<FunnelMail>): FunnelMail => ({ job_id: "j", recipient_name: "Priya", recipient: "p@x.com", company: "Kapture", replied: false, bounced: false, sent_at: "2026-12-01T00:00:00Z", archived_at: null, due: false, opens: 0, ...o });

const input = (o: Partial<FunnelInput> = {}): FunnelInput => ({
  roles: [
    role({}),
    role({ exp_bucket: "unknown" }),
    role({ exp_bucket: "senior" }),
    role({ triage: "yes", stage: "people", company: "Increff" }),
    role({ triage: "yes", stage: "drafted", company: "Dozee" }),
    role({ triage: "yes", stage: "interview", company: "Nuclei" }),
    role({ found_at: "2026-11-01T00:00:00Z" }),
  ],
  mail: [mail({ replied: true }), mail({ due: true, opens: 3, recipient_name: "Rahul", company: "Glomo" }), mail({ archived_at: "2026-12-02T00:00:00Z" }), mail({ job_id: null })],
  uncheckedNew: 4,
  now,
  ...o,
});

describe("funnelBands", () => {
  it("counts each band, hides senior from review and ignores archived or general mail", () => {
    const b = Object.fromEntries(funnelBands(input()).map((x) => [x.key, x]));
    expect(b.found.count).toBe(6 + 4); // 6 roles this week + 4 unchecked
    expect(b.review.count).toBe(3); // junior, unknown and the older junior; not the senior one
  });
  it("marks bands that wait on you and keeps fixed widths", () => {
    const bands = funnelBands(input());
    expect(bands.map((b) => b.key)).toEqual(["found", "review", "shortlisted", "contacts", "ready", "sent", "replied", "interview"]);
    expect(bands.find((b) => b.key === "contacts")).toMatchObject({ count: 1, waiting: true, width: 68 });
    expect(bands.find((b) => b.key === "ready")).toMatchObject({ count: 1, waiting: true });
    expect(bands.find((b) => b.key === "sent")).toMatchObject({ count: 2, waiting: true });
    expect(bands.find((b) => b.key === "replied")).toMatchObject({ count: 1, waiting: true });
    expect(bands.find((b) => b.key === "interview")).toMatchObject({ count: 1, waiting: false });
  });
});

describe("todayTasks", () => {
  it("lists only stages with work, in funnel order, in plain words", () => {
    const t = todayTasks(input());
    expect(t.map((x) => x.key)).toEqual(["review", "contacts", "ready", "sent", "replied"]);
    expect(t[0].title).toMatch(/^Look at \d+ new roles?$/);
    expect(t[1]).toMatchObject({ title: "Find people at 1 company", detail: expect.stringContaining("Increff") });
    expect(t[3].detail).toContain("opened it more than once");
    expect(t[4].detail).toContain("Priya (Kapture)");
  });
  it("is empty when nothing waits", () => {
    expect(todayTasks({ roles: [], mail: [], uncheckedNew: 0, now })).toEqual([]);
  });
  it("offers unchecked links when nothing else is in review", () => {
    const t = todayTasks({ roles: [], mail: [], uncheckedNew: 5, now });
    expect(t).toHaveLength(1);
    expect(t[0].title).toBe("Skim 5 unchecked links");
  });
});

describe("foundLine", () => {
  it("summarises found and worth a look", () => {
    expect(foundLine(input())).toMatch(/links? found this week, 3 worth a look/);
  });
});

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
