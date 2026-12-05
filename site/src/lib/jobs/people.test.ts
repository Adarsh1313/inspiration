import { describe, expect, it } from "vitest";
import type { Outreach } from "../outreach";
import { pickPeople, pipelineStatus, rowSteps, tierFor, type Candidate } from "./people";

const c = (id: string, title: string, o: Partial<Candidate> = {}): Candidate => ({ id, name: id, title, email: `${id}@x.com`, person_role: null, ...o });

describe("pickPeople", () => {
  const role = "Product Designer";
  it("founder first, then hiring manager, then someone close; max 3", () => {
    const list = [c("peer", "Senior Product Designer"), c("hr", "Talent Partner", { person_role: "hr" }), c("mgr", "Head of Design"), c("ceo", "Co-founder & CEO"), c("pm", "Product Manager")];
    expect(pickPeople(list, role).map((p) => `${p.id}:${p.tier}`)).toEqual(["ceo:founder", "mgr:manager", "peer:close"]);
  });
  it("drops irrelevant titles, people without email and people already reached", () => {
    const list = [c("sales", "Head of Sales"), c("fin", "Finance Manager"), c("ops", "Recruiting Ops Coordinator"), c("noemail", "Founder", { email: null }), c("done", "Founder", { reached_out: true })];
    expect(pickPeople(list, role)).toEqual([]);
  });
  it("uses HR only to fill a gap, and dedupes by email", () => {
    const list = [c("f", "Founder"), c("f2", "CEO", { email: "F@x.com" }), c("hr", "Recruiter", { person_role: "hr" })];
    expect(pickPeople(list, role).map((p) => p.id)).toEqual(["f", "hr"]);
  });
  it("respects a person_role set by hand", () => {
    expect(tierFor(c("a", "Builder", { person_role: "founder" }), role)).toBe("founder");
    expect(tierFor(c("a", "Lead Engineer"), role)).toBe("close");
    expect(tierFor(c("a", "Engineering Manager"), "Frontend Engineer")).toBe("manager");
  });
});

const at = (d: string) => `${d}T06:30:00Z`;
const mail = (o: Partial<Outreach>): Outreach => ({
  id: "m", tracker_id: "t", recipient: "a@x.com", recipient_name: null, company: null, subject: "", thread_id: null, sent_at: at("2026-12-01"),
  first_open_at: null, last_activity_at: null, opens: 0, replied: false, bounced: false, job_id: "j", contact_id: null, nudge_status: "none", archived_at: null,
  reply_at: null, nudge1_at: null, nudge2_at: null, ...o,
});

describe("pipelineStatus", () => {
  const job = { stage: "reached-out" as const };
  it("walks Waiting → Nudge due → Nudged → Gone quiet → Replied", () => {
    expect(pipelineStatus(job, [], new Date(at("2026-12-02")))).toBeNull();
    expect(pipelineStatus(job, [mail({})], new Date(at("2026-12-02")))).toBe("waiting");
    expect(pipelineStatus(job, [mail({})], new Date(at("2026-12-04")))).toBe("nudge-due");
    expect(pipelineStatus(job, [mail({ nudge1_at: at("2026-12-04") })], new Date(at("2026-12-07")))).toBe("nudged");
    expect(pipelineStatus(job, [mail({ nudge1_at: at("2026-12-04"), nudge2_at: at("2026-12-14") })], new Date(at("2026-12-29")))).toBe("gone-quiet");
    expect(pipelineStatus(job, [mail({}), mail({ reply_at: at("2026-12-03") })], new Date(at("2026-12-20")))).toBe("replied");
  });
  it("Interview and Rejected only come from the confirmed stage; the tracker flag is ignored", () => {
    expect(pipelineStatus({ stage: "interview" }, [], new Date())).toBe("interview");
    expect(pipelineStatus({ stage: "closed", reject_reason: "rejected" }, [mail({})], new Date())).toBe("rejected");
    expect(pipelineStatus(job, [mail({ replied: true })], new Date(at("2026-12-02")))).toBe("waiting");
  });
});

describe("rowSteps", () => {
  it("marks teardown n.a. without a founder and failed steps after a finished run", () => {
    expect(rowSteps({ picked: [{ tier: "manager" }], hasTeardown: false, drafts: 1, sent: false, run: null })).toEqual({ people: "done", teardown: "na", draft: "done", sent: "todo" });
    expect(rowSteps({ picked: [], hasTeardown: false, drafts: 0, sent: false, run: "finished" })).toMatchObject({ people: "failed", draft: "todo" });
    expect(rowSteps({ picked: [{ tier: "founder" }, { tier: "close" }], hasTeardown: false, drafts: 1, sent: false, run: "active" })).toEqual({ people: "done", teardown: "running", draft: "running", sent: "todo" });
  });
});
