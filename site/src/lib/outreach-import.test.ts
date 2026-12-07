import { describe, expect, it } from "vitest";
import { classifySentMail, matchDraft, parseSentBatch, type SentMail } from "./outreach-import";

const companies = [
  { id: "k", name: "Kapture", domain: "kapture.cx" },
  { id: "s", name: "Superkalam", domain: null },
  { id: "a", name: "AI", domain: null },
];
const msg = (o: Partial<SentMail>): SentMail => ({ thread_id: "t1", to: "asha@startup.io", subject: "Hello", body: "", sent_at: "2026-12-09T05:00:00Z", ...o });

describe("classifySentMail", () => {
  it("keeps a cold email that names a known company", () => {
    expect(classifySentMail(msg({ subject: "Product Designer role at Superkalam", body: "I made a teardown of your onboarding." }), companies)).toMatchObject({ kind: "job", company: { id: "s" } });
    expect(classifySentMail(msg({ to: "priya@kapture.cx", subject: "Quick question" }), companies)).toMatchObject({ kind: "job", company: { id: "k" } });
  });
  it("drops personal mail, newsletters, invites, receipts and old mail", () => {
    expect(classifySentMail(msg({ to: "bharath1112@gmail.com", subject: "Superkalam role" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ to: "mom@gmail.com", subject: "Dinner sunday?", body: "see you" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ to: "news@letter.com", subject: "Re: weekly", body: "To unsubscribe click here" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ subject: "Accepted: Design chat @ Tue", to: "x@co.com" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ to: "noreply@kapture.cx" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ subject: "Kapture role", sent_at: "2026-12-01T05:00:00Z" }), companies).kind).toBe("skip");
    expect(classifySentMail(msg({ to: "me@gmail.com", subject: "Kapture" }), companies, "me@gmail.com").kind).toBe("skip");
  });
  it("cold mail to a work address with no known company is general", () => {
    expect(classifySentMail(msg({ to: "bharath@studio.design", subject: "Would love to connect", body: "Saw your design work" }), companies)).toMatchObject({ kind: "general", company: null });
  });
  it("matches whole words only and ignores names under 3 letters", () => {
    expect(classifySentMail(msg({ to: "x@gmail.com", subject: "Using AI tools", body: "kaptured" }), companies).kind).toBe("skip");
  });
});

describe("matchDraft", () => {
  const drafts = [
    { id: "d1", to: "asha@startup.io", subject: "Designer role at Superkalam", thread_id: null, status: "drafted" },
    { id: "d2", to: "asha@startup.io", subject: "Other", thread_id: "t9", status: "drafted" },
  ];
  it("matches by thread first, then by subject ignoring Re:", () => {
    expect(matchDraft({ to: "Asha@startup.io", subject: "whatever", thread_id: "t9" }, drafts)?.id).toBe("d2");
    expect(matchDraft({ to: "asha@startup.io", subject: "Re: Designer role at Superkalam", thread_id: "t1" }, drafts)?.id).toBe("d1");
    expect(matchDraft({ to: "b@startup.io", subject: "Designer role at Superkalam", thread_id: "t1" }, drafts)).toBeNull();
  });
});

describe("parseSentBatch", () => {
  it("keeps valid messages and pulls the address out of a display name", () => {
    expect(parseSentBatch({ messages: [{ thread_id: "t", to: "Asha <ASHA@x.com>", sent_at: "2026-10-01T00:00:00Z", subject: "s" }, { to: "a@x.com" }] })).toEqual([
      { thread_id: "t", to: "asha@x.com", to_name: null, subject: "s", body: "", sent_at: "2026-10-01T00:00:00.000Z" },
    ]);
  });
});

import { historyRows } from "./outreach-import";
import type { Outreach } from "./outreach";
describe("historyRows", () => {
  const at = (d: string) => `${d}T06:30:00Z`;
  const e = (id: string, o: Partial<Outreach>): Outreach => ({
    id, tracker_id: id, recipient: `${id}@x.com`, recipient_name: null, company: null, subject: "", thread_id: null, sent_at: at("2027-01-12"),
    first_open_at: null, last_activity_at: null, opens: 0, replied: false, bounced: false, job_id: null, contact_id: null, nudge_status: "none", archived_at: null,
    reply_at: null, nudge1_at: null, nudge2_at: null, kind: "job", ...o,
  });
  const list = [e("old", { sent_at: at("2026-10-11") }), e("due", {}), e("int", { job_id: "j1", reply_at: at("2027-01-13") }), e("rej", { job_id: "j2", reply_at: at("2027-01-13") }), e("quiet", { sent_at: at("2026-12-13") }), e("gen", { kind: "general" })];
  const jobs = new Map([["j1", { stage: "interview", reject_reason: null }], ["j2", { stage: "closed", reject_reason: "rejected" }]]);
  const now = new Date(at("2027-01-15"));
  const ids = (f: Parameters<typeof historyRows>[2]) => historyRows(list, jobs, f, now).map((x) => x.id);
  it("keeps job mail since 7 Dec and filters by state", () => {
    expect(ids("all").sort()).toEqual(["due", "int", "quiet", "rej"]);
    expect(ids("nudge")).toEqual(["due"]);
    expect(ids("interview")).toEqual(["int"]);
    expect(ids("rejected")).toEqual(["rej"]);
    expect(ids("quiet")).toEqual(["quiet"]);
  });
});
