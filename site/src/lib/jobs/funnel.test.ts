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
