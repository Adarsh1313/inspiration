import { describe, expect, it } from "vitest";
import { buildCommandCenter, topWaiting, urgency, type CommandRaw } from "./command-center";

const now = new Date("2026-12-02T10:00:00Z");
const raw: CommandRaw = {
  inbox: { count: 3, oldest: "2026-11-30T10:00:00Z" },
  peopleNeeded: 0,
  ready: 0,
  drafted: { count: 0, oldest: null },
  stale: 0,
  nudges: { count: 2, oldest: "2026-11-26T10:00:00Z" },
  runs: { queued: 1, running: 0, waitingLimit: 0, lastDoneAt: "2026-12-01T10:00:00Z", linkedinNote: null },
  runnerSeenAt: "2026-12-02T09:55:00Z",
  trackerSeenAt: "2026-12-02T08:00:00Z",
  briefBuiltAt: "2026-12-02T01:45:00Z",
  requests: { count: 0, oldest: null },
  picks: { count: 0, oldest: null },
  designIssues: 5,
  actionsPending: 0,
  notes: 4,
  watch: 2,
  scoreboard: { approved: 2, sent: 5, replies: 1 },
};

describe("command center", () => {
  it("uses the nudge traffic light: yellow at 2 days, red at 5", () => {
    expect([urgency(null), urgency(1), urgency(2), urgency(4), urgency(5)]).toEqual(["ok", "ok", "warn", "warn", "late"]);
  });

  it("shows CTAs only for steps with something waiting, with their age", () => {
    const jobs = buildCommandCenter(raw, now).areas[0].steps;
    const inbox = jobs.find((s) => s.id === "inbox")!;
    expect(inbox).toMatchObject({ kind: "you", count: 3, ageDays: 2 });
    expect(inbox.cta).toEqual({ label: "Approve 3 roles", href: "/jobs?tab=inbox" });
    expect(jobs.find((s) => s.id === "send")!.ageDays).toBeNull();
    expect(jobs.find((s) => s.id === "nudge")!.ageDays).toBe(6);
  });

  it("flags an offline runner with the waiting runs", () => {
    const cc = buildCommandCenter({ ...raw, runnerSeenAt: "2026-12-02T04:00:00Z" }, now);
    expect(cc.health[0].ok).toBe(false);
    expect(cc.health[0].detail).toContain("1 run waiting");
    expect(buildCommandCenter(raw, now).health[0].ok).toBe(true);
  });

  it("lists the most overdue waiting items first for the brief", () => {
    const top = topWaiting(buildCommandCenter(raw, now), 2);
    expect(top[0].text).toContain("Nudge 2 people");
    expect(top).toHaveLength(2);
  });
});
