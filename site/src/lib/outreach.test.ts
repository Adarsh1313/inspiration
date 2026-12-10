import { describe, expect, it } from "vitest";
import { bucketOutreach, isTestMail, statusCell, byKind, companyFromDomain, daysWaiting, matchOutreach, nudgeDue, nudgeNow, parseReply, parseSummaries, realReply, stageFromOutreach, type Outreach , turnOf } from "./outreach";

const now = new Date("2026-12-05T10:00:00Z");
const base: Outreach = {
  id: "1", tracker_id: "t1", recipient: "asha@superkalam.com", recipient_name: null, company: null, subject: "Hi", thread_id: null,
  sent_at: "2026-12-01T10:00:00Z", first_open_at: "2026-12-01T12:00:00Z", last_activity_at: "2026-12-01T12:00:00Z",
  opens: 1, replied: false, bounced: false, job_id: null, contact_id: null, nudge_status: "none",
};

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
  it("counts days since the last sign of life", () => {
    expect(daysWaiting(base, now)).toBe(3);
  });
});

// 2026-12-01 is a Tuesday. IST noon = 06:30 UTC.
const at = (d: string) => `${d}T06:30:00Z`;
const mk = (o: Partial<Outreach> & { id: string }): Outreach => ({
  tracker_id: o.id, recipient: `${o.id}@x.com`, recipient_name: null, company: null, subject: "", thread_id: null, sent_at: at("2026-12-01"),
  first_open_at: null, last_activity_at: null, opens: 0, replied: false, bounced: false, job_id: "j", contact_id: null, nudge_status: "none", archived_at: null,
  reply_at: null, nudge1_at: null, nudge2_at: null, ...o,
});

describe("nudgeDue", () => {
  it("nudge 1 after 3 business days, nudge 2 after 9 from the send, never a third", () => {
    expect(nudgeDue(mk({ id: "a" }), new Date(at("2026-12-03")))).toBe(0);
    expect(nudgeDue(mk({ id: "a" }), new Date(at("2026-12-04")))).toBe(1);
    expect(nudgeDue(mk({ id: "a", nudge1_at: at("2026-12-04") }), new Date(at("2026-12-11")))).toBe(0); // 8 bd
    expect(nudgeDue(mk({ id: "a", nudge1_at: at("2026-12-04") }), new Date(at("2026-12-14")))).toBe(2); // 9 bd
    expect(nudgeDue(mk({ id: "a", nudge1_at: at("2026-12-04"), nudge2_at: at("2026-12-14") }), new Date(at("2027-01-30")))).toBe(0);
  });
  it("is never due once replied, archived, bounced or queued", () => {
    const late = new Date(at("2026-12-08"));
    for (const o of [{ reply_at: at("2026-12-02") }, { archived_at: at("2026-12-02") }, { bounced: true }, { nudge_status: "queued" as const }]) expect(nudgeDue(mk({ id: "a", ...o }), late)).toBe(0);
  });
});

describe("bucketOutreach", () => {
  const now = new Date(at("2026-12-15")); // Tue, 10 bd after 2026-12-01
  const list = [
    mk({ id: "flag", replied: true, sent_at: at("2026-12-14") }), // tracker flag only
    mk({ id: "real", reply_at: at("2026-12-10") }),
    mk({ id: "quiet" }),
    mk({ id: "nudge", sent_at: at("2026-12-09"), first_open_at: at("2026-12-09") }),
    mk({ id: "unopened", sent_at: at("2026-12-14") }),
    mk({ id: "waiting", sent_at: at("2026-12-14"), first_open_at: at("2026-12-14") }),
    mk({ id: "arch", archived_at: at("2026-12-02"), reply_at: at("2026-12-02") }),
    mk({ id: "bounce", bounced: true, sent_at: at("2026-12-14") }),
  ];
  const b = bucketOutreach(list, now);
  const ids = (k: keyof typeof b) => b[k].map((e) => e.id);
  it("a tracker reply flag alone never lands in They replied", () => {
    expect(ids("replied")).toEqual(["real"]);
    expect(ids("notOpened")).toContain("flag");
  });
  it("follows the priority order", () => {
    expect(ids("archived")).toEqual(["arch"]);
    expect(ids("quiet")).toEqual(["quiet"]);
    expect(ids("nudgeNow")).toEqual(["nudge"]);
    expect(ids("waiting")).toEqual(["waiting"]);
    expect(ids("bounced")).toEqual(["bounce"]);
  });
  it("counts sum to rows and bounces stay out of Waiting", () => {
    expect(Object.values(b).reduce((n, xs) => n + xs.length, 0)).toBe(list.length);
    expect(ids("waiting")).not.toContain("bounce");
  });
  it("gone quiet at 10 business days, counted over weekends", () => {
    // Sent Fri 2026-12-04: 10 bd later is Fri 2026-12-18, not Mon 2026-12-14 (6 calendar days for a 6-bd count).
    const e = mk({ id: "q", sent_at: at("2026-12-04"), nudge1_at: at("2026-12-04"), nudge2_at: at("2026-12-04") });
    expect(bucketOutreach([e], new Date(at("2026-12-17"))).quiet).toHaveLength(0);
    expect(bucketOutreach([e], new Date(at("2026-12-18"))).quiet).toHaveLength(1);
  });
  it("the quiet clock restarts at the last nudge", () => {
    expect(bucketOutreach([mk({ id: "n", nudge1_at: at("2026-12-04") })], now).quiet).toHaveLength(0);
  });
  it("nudgeNow keeps job emails (not General ones)", () => {
    expect(nudgeNow([mk({ id: "a" }), mk({ id: "b", kind: "general" })], new Date(at("2026-12-04"))).map((e) => e.id)).toEqual(["a"]);
  });
  it("splits Jobs and General; General hides archived", () => {
    const l = [mk({ id: "j" }), mk({ id: "g", job_id: null }), mk({ id: "ga", job_id: null, archived_at: at("2026-12-02") }), mk({ id: "ja", archived_at: at("2026-12-02") })];
    expect(byKind(l, "job").map((e) => e.id)).toEqual(["j", "ja"]);
    expect(byKind(l, "general").map((e) => e.id)).toEqual(["g"]);
  });
});

describe("real replies", () => {
  const me = "me@gmail.com";
  it("accepts a reply from someone else", () => {
    expect(realReply({ from: "Asha <asha@superkalam.com>", at: at("2026-12-02"), snippet: "Thanks, let's talk" }, me)).toEqual({ ok: true });
  });
  it("rejects my own mail, bounces and auto-replies", () => {
    expect(realReply({ from: "Me <me@gmail.com>", at: at("2026-12-02") }, me)).toMatchObject({ reason: "mine" });
    expect(realReply({ from: "MAILER-DAEMON@google.com", at: at("2026-12-02") }, me)).toMatchObject({ reason: "bounce" });
    expect(realReply({ from: "postmaster@x.com", at: at("2026-12-02") }, me)).toMatchObject({ reason: "bounce" });
    expect(realReply({ from: "a@x.com", at: at("2026-12-02"), auto_submitted: "auto-replied" }, me)).toMatchObject({ reason: "auto" });
    expect(realReply({ from: "a@x.com", at: at("2026-12-02"), auto_submitted: "no" }, me)).toEqual({ ok: true });
    expect(realReply({ from: "a@x.com", at: at("2026-12-02"), subject: "Out of Office: back Monday" }, me)).toMatchObject({ reason: "auto" });
  });
  it("validates the payload", () => {
    expect(parseReply({ from: "a@x.com", at: "nope" })).toBeNull();
    expect(parseReply({ at: at("2026-12-02") })).toBeNull();
    expect(parseReply({ from: " a@x.com ", at: at("2026-12-02"), snippet: "x".repeat(900) })).toMatchObject({ from: "a@x.com", snippet: "x".repeat(500), auto_submitted: null });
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

describe("test mail and status cell", () => {
  it("flags example.com domains and the owner's own address", () => {
    expect(isTestMail("marcus@northwindrobotics.example.com")).toBe(true);
    expect(isTestMail("me@gmail.com", "me@gmail.com")).toBe(true);
    expect(isTestMail("founder@acme.io", "me@gmail.com")).toBe(false);
  });
  it("reads like the canvas", () => {
    const now = new Date("2026-12-10T05:00:00Z");
    const e = { sent_at: "2026-12-09T05:00:00Z", first_open_at: "2026-12-09T06:00:00Z", opens: 3, reply_at: null, archived_at: null, bounced: false, nudge_status: null, nudge1_at: null, nudge2_at: null, last_activity_at: null, kind: "job" } as never;
    expect(statusCell(e, now)).toEqual({ label: "✓✓ Opened", sub: "3 times" });
    expect(statusCell({ ...(e as object), first_open_at: null, opens: 0 } as never, now)).toEqual({ label: "✓ Not opened", sub: null });
    expect(statusCell({ ...(e as object), reply_at: "2026-12-09T09:00:00Z" } as never, now).label).toBe("↩ Replied");
  });
});

describe("turnOf", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const e = (over: Partial<Outreach>) => ({ sent_at: "2026-12-09T09:00:00Z", reply_at: null, archived_at: null, bounced: false, nudge1_at: null, nudge2_at: null, nudge_status: "none", ...over }) as Outreach;
  it("is yours while their reply is the newest word", () => {
    expect(turnOf(e({ reply_at: "2026-12-10T09:00:00Z" }), now)).toBe("yours");
    expect(turnOf(e({ reply_at: "2026-12-10T09:00:00Z", nudge1_at: "2026-12-10T10:00:00Z" }), now)).toBe("theirs");
  });
  it("is a nudge once one is due, and theirs before that", () => {
    expect(turnOf(e({ sent_at: "2026-12-01T09:00:00Z" }), now)).toBe("nudge");
    expect(turnOf(e({}), now)).toBe("theirs");
  });
  it("closes bounced and archived mail", () => {
    expect(turnOf(e({ bounced: true }), now)).toBe("closed");
    expect(turnOf(e({ archived_at: "2026-12-09T10:00:00Z" }), now)).toBe("closed");
  });
});
