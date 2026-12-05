import { describe, expect, it } from "vitest";
import { companyFromDomain, daysWaiting, filterOutreach, nudgeList, waitLevel, matchOutreach, needsFollowUp, parseSummaries, stageFromOutreach, type Outreach } from "./outreach";

const now = new Date("2026-12-05T10:00:00Z");
const base: Outreach = {
  id: "1", tracker_id: "t1", recipient: "asha@superkalam.com", recipient_name: null, company: null, subject: "Hi", thread_id: null,
  sent_at: "2026-12-01T10:00:00Z", first_open_at: "2026-12-01T12:00:00Z", last_activity_at: "2026-12-01T12:00:00Z",
  opens: 1, replied: false, bounced: false, job_id: null, contact_id: null, nudge_status: "none",
};

describe("needsFollowUp", () => {
  it("is true for an opened, unanswered email with no activity for 3 days", () => {
    expect(needsFollowUp(base, 3, now)).toBe(true);
    expect(needsFollowUp({ ...base, last_activity_at: "2026-12-04T10:00:00Z" }, 3, now)).toBe(false);
    expect(needsFollowUp({ ...base, replied: true }, 3, now)).toBe(false);
    expect(needsFollowUp({ ...base, first_open_at: null }, 3, now)).toBe(false);
    expect(needsFollowUp({ ...base, nudge_status: "queued" }, 3, now)).toBe(false);
  });
  it("filters and sorts newest first", () => {
    const list = [base, { ...base, id: "2", sent_at: "2026-12-03T00:00:00Z", first_open_at: null }];
    expect(filterOutreach(list, "unopened", now).map((e) => e.id)).toEqual(["2"]);
    expect(filterOutreach(list, "all", now).map((e) => e.id)).toEqual(["2", "1"]);
  });
});

describe("matching", () => {
  it("guesses companies from work domains only", () => {
    expect(companyFromDomain("asha@superkalam.com")).toBe("Superkalam");
    expect(companyFromDomain("x@frnd.co.in")).toBe("Frnd");
    expect(companyFromDomain("me@gmail.com")).toBeNull();
  });
  const contacts = [{ id: "k1", company_id: "c1", email: "asha@superkalam.com" }];
  const companies = [{ id: "c1", name: "SuperKalam" }, { id: "c2", name: "Swym" }];
  const roles = [
    { id: "j1", company_id: "c1", stage: "drafted" as const, triage: "yes" },
    { id: "j2", company_id: "c2", stage: "ready" as const, triage: "yes" },
  ];
  it("links by contact email first, then by company name", () => {
    expect(matchOutreach(base, contacts, companies, roles)).toEqual({ contact_id: "k1", job_id: "j1" });
    expect(matchOutreach({ recipient: "hr@swym.it", company: null }, contacts, companies, roles)).toEqual({ contact_id: null, job_id: "j2" });
    expect(matchOutreach({ recipient: "me@gmail.com", company: null }, contacts, companies, roles)).toEqual({ contact_id: null, job_id: null });
  });
  it("moves linked roles forward only", () => {
    expect(stageFromOutreach({ replied: false, bounced: false }, "drafted")).toBe("reached-out");
    expect(stageFromOutreach({ replied: true, bounced: false }, "reached-out")).toBe("replied");
    expect(stageFromOutreach({ replied: false, bounced: false }, "replied")).toBeNull();
    expect(stageFromOutreach({ replied: true, bounced: false }, "closed")).toBeNull();
  });
});

describe("parseSummaries", () => {
  it("keeps valid rows and normalises them", () => {
    const out = parseSummaries({ emails: [
      { tracker_id: "a", recipient: "Asha@X.co", sent_at: "2026-12-01T10:00:00Z", opens: 2, replied: true },
      { tracker_id: "b", recipient: "nope", sent_at: "2026-12-01T10:00:00Z" },
      { tracker_id: "c", recipient: "c@x.co", sent_at: "yesterday" },
    ] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ recipient: "asha@x.co", opens: 2, replied: true, bounced: false });
  });
});

describe("nudge clock", () => {
  it("counts days since the last sign of life and sets the light", () => {
    expect(daysWaiting(base, now)).toBe(3);
    expect(waitLevel(1)).toBe("ok");
    expect(waitLevel(2)).toBe("warn");
    expect(waitLevel(5)).toBe("late");
  });
  it("nudgeList only keeps role-linked threads that are due", () => {
    const list = [base, { ...base, id: "2", job_id: "j1" }];
    expect(nudgeList(list, now).map((e) => e.id)).toEqual(["2"]);
  });
});

import { urgencyColumns, viewOutreach } from "./outreach";

describe("cold email views and columns", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  const mk = (o: Partial<Outreach> & { id: string }): Outreach => ({
    tracker_id: o.id, recipient: `${o.id}@x.com`, recipient_name: null, company: null, subject: "", thread_id: null, sent_at: "2026-12-04T00:00:00Z",
    first_open_at: null, last_activity_at: null, opens: 0, replied: false, bounced: false, job_id: "j", contact_id: null, nudge_status: "none", archived_at: null, ...o,
  });
  const list = [
    mk({ id: "a", replied: true }),
    mk({ id: "b", sent_at: "2026-11-28T00:00:00Z", opens: 1 }),
    mk({ id: "c", sent_at: "2026-11-27T00:00:00Z", opens: 4 }),
    mk({ id: "d" }),
    mk({ id: "e", job_id: null }),
    mk({ id: "f", archived_at: "2026-12-01T00:00:00Z" }),
    mk({ id: "g", bounced: true, sent_at: "2026-11-20T00:00:00Z" }),
  ];
  it("splits job, general and archived", () => {
    expect(viewOutreach(list, "job").map((e) => e.id).sort()).toEqual(["a", "b", "c", "d", "g"]);
    expect(viewOutreach(list, "general").map((e) => e.id)).toEqual(["e"]);
    expect(viewOutreach(list, "archived").map((e) => e.id)).toEqual(["f"]);
  });
  it("orders follow-ups warm first and keeps bounces apart", () => {
    const c = urgencyColumns(viewOutreach(list, "job"), now);
    expect(c.reply.map((e) => e.id)).toEqual(["a"]);
    expect(c.follow.map((e) => e.id)).toEqual(["c", "b"]);
    expect(c.waiting.map((e) => e.id)).toEqual(["d"]);
    expect(c.bounced.map((e) => e.id)).toEqual(["g"]);
  });
});

describe("tracker kind and archive", () => {
  const base = { tracker_id: "t1", recipient: "a@b.com", sent_at: "2026-12-01T00:00:00Z" };
  it("passes kind and archived_at through; unknown kinds become job", () => {
    const [a, b] = parseSummaries({ emails: [{ ...base, kind: "general", archived_at: "2026-12-02T00:00:00Z" }, { ...base, tracker_id: "t2", kind: "weird" }] });
    expect(a).toMatchObject({ kind: "general", archived_at: "2026-12-02T00:00:00.000Z" });
    expect(b).toMatchObject({ kind: "job", archived_at: null });
  });
});
