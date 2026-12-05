import { describe, expect, it } from "vitest";
import { dropReasons, longDue, overnight, runLog } from "./morning";

const now = new Date("2026-12-06T04:00:00Z");
const run = (o: Partial<Parameters<typeof dropReasons>[0]>) => ({ source: "yc", seen: 40, opened: 30, blocked: 2, has_date: 20, has_experience: 12, passed: 5, shortlisted: 3, note: "", created_at: "2026-12-06T01:00:00Z", ...o });

describe("runLog", () => {
  it("keeps the latest run per portal in the last 24 h, failed first", () => {
    const rows = runLog([run({}), run({ created_at: "2026-12-05T20:00:00Z", shortlisted: 9 }), run({ source: "wellfound", seen: 0, note: "login wall" }), run({ source: "old", created_at: "2026-12-04T00:00:00Z" })], now);
    expect(rows.map((r) => [r.source, r.failed, r.fresh])).toEqual([["wellfound", true, 3], ["yc", false, 3]]);
  });
  it("names the two biggest drop reasons", () => {
    expect(dropReasons(run({}))).toEqual(["10 no date", "8 no years"]);
  });
  it("prefers the reasons the fetcher wrote in its note", () => {
    expect(dropReasons(run({ note: "32 boards; dropped: title 1386, location 304, old 15, size 21" }))).toEqual(["1386 wrong title", "304 wrong location"]);
  });
});

describe("overnight", () => {
  it("counts each area over 24 h and shows empty areas", () => {
    const a = overnight([
      { at: "2026-12-06T02:00:00Z", category: "cold-email", kind: "nudge" },
      { at: "2026-12-06T02:00:00Z", category: "cold-email", kind: "nudge" },
      { at: "2026-12-06T03:00:00Z", category: "cold-email", kind: "reply" },
      { at: "2026-12-01T03:00:00Z", category: "design", kind: "add" },
    ], now);
    expect(a.find((x) => x.key === "cold-email")).toMatchObject({ total: 3, kinds: [{ kind: "nudge", n: 2 }, { kind: "reply", n: 1 }] });
    expect(a.find((x) => x.key === "design")?.total).toBe(0);
  });
});

describe("longDue", () => {
  const loop = { id: "l1", title: "Ship it", project_label: "Hub", status: "open", remind_on: null, last_session_at: "2026-11-20T00:00:00Z", updated_at: "2026-11-20T00:00:00Z" };
  const project = { id: "p1", name: "Hub", slug: "hub", archived_at: null, issues: [{ number: 4, title: "Fix", url: "https://gh/4" }] };
  it("merges stale loops, ideas and open issues, oldest first", () => {
    const items = longDue(
      [loop, { ...loop, id: "l2", last_session_at: "2026-12-05T00:00:00Z" }, { ...loop, id: "l3", remind_on: "2026-12-06", last_session_at: "2026-12-05T00:00:00Z" }],
      [project],
      [
        { id: "e1", project_id: "p1", text: "idea one\nmore", created_at: "2026-11-10T00:00:00Z", ticketed_at: null, issues: null },
        { id: "e2", project_id: "p1", text: "t", created_at: "2026-11-01T00:00:00Z", ticketed_at: "2026-11-05T00:00:00Z", issues: [{ number: 4, title: "Fix", url: "https://gh/4" }, { number: 5, title: "Closed", url: "https://gh/5" }] },
        { id: "e3", project_id: "p1", text: "new", created_at: "2026-12-04T00:00:00Z", ticketed_at: null, issues: null },
      ],
      now,
    );
    expect(items.map((i) => [i.kind, i.id, i.title])).toEqual([["issue", "e2", "#4 Fix"], ["idea", "e1", "idea one"], ["loop", "l1", "Ship it"], ["loop", "l3", "Ship it"]]);
  });
  it("hides snoozed loops and projects", () => {
    expect(longDue([{ ...loop, snoozed_until: "2026-12-07T00:00:00Z" }], [{ ...project, idea_snoozed_until: "2026-12-07T00:00:00Z" }], [{ id: "e1", project_id: "p1", text: "x", created_at: "2026-11-01T00:00:00Z", ticketed_at: null, issues: null }], now)).toEqual([]);
  });
});
