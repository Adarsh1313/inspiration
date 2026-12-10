import { describe, expect, it } from "vitest";
import { inPipeline, readFollowUps, readNewRoles, readOpenLoops, readPipelineCount } from "./counts";
import { cumulativeFunnel } from "./jobs/funnel";

/** A minimal Supabase stand-in: every chained call returns the builder, awaiting it yields `result`. */
function db(result: { data?: unknown[]; count?: number }) {
  const b: any = new Proxy(() => b, { get: (_t, k) => (k === "then" ? (res: (v: unknown) => void) => res({ data: result.data ?? [], count: result.count ?? 0 }) : () => b) });
  return { from: () => b } as never;
}
const now = new Date("2026-12-10T05:00:00Z");

describe("counts", () => {
  it("new roles is the count the query returns", async () => expect(await readNewRoles(db({ count: 7 }))).toBe(7));
  it("pipeline count drops closed roles unless rejected", async () => {
    const rows = [{ stage: "people", reject_reason: null }, { stage: "closed", reject_reason: null }, { stage: "closed", reject_reason: "rejected" }];
    expect(rows.filter(inPipeline)).toHaveLength(2);
    expect(await readPipelineCount(db({ data: rows }))).toBe(2);
  });
  it("open loops skips snoozed", async () => {
    expect(await readOpenLoops(db({ data: [{ id: "a", snoozed_until: null }, { id: "b", snoozed_until: "2026-12-20T00:00:00Z" }, { id: "c", snoozed_until: "2026-12-01T00:00:00Z" }] }), now)).toBe(2);
  });
  it("open loops count only the 3 newest per project", async () => {
    const rows = [1, 2, 3, 4, 5].map((d) => ({ id: `l${d}`, project_id: "p1", status: "open", last_session_at: `2026-12-0${d}T00:00:00Z`, snoozed_until: null }));
    expect(await readOpenLoops(db({ data: rows }), now)).toBe(3);
  });
  it("follow-ups ignore general mail", async () => {
    const e = (o: object) => ({ kind: "job", sent_at: "2026-11-20T05:00:00Z", archived_at: null, reply_at: null, bounced: false, first_open_at: null, last_activity_at: null, nudge1_at: null, nudge2_at: null, ...o });
    const n = await readFollowUps(db({ data: [e({}), e({ kind: "general" })] }), now);
    expect(n).toBeLessThanOrEqual(1);
  });
});

describe("funnel", () => {
  it("Started is never below Sent in a window", () => {
    const jobs = [
      { found_at: "2026-10-01T00:00:00Z", outreach_started_at: "2026-10-02T00:00:00Z", sent_at: "2026-12-08T00:00:00Z", reply_at: null },
      { found_at: "2026-12-08T00:00:00Z", outreach_started_at: null, sent_at: "2026-12-09T00:00:00Z", reply_at: null },
    ];
    const f = Object.fromEntries(cumulativeFunnel(jobs, 7, now).map((s) => [s.key, s.count]));
    expect(f.started).toBeGreaterThanOrEqual(f.sent);
  });
});
