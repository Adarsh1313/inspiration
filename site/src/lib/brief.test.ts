import { describe, expect, it } from "vitest";
import { buildBrief, istDay, pageLines, type BriefData } from "./brief";

const empty: BriefData = {
  needs: { items: [], more: 0 },
  jobs: { found: 0, kept: 0, fetched: false, newRoles: 0 },
  cold: { sent: 0, to: [], replies: [], opens: 0 },
  loops: { sessions: 0, projects: [], open: 0 },
  projects: { issues: 0, prs: 0 },
  design: { added: 0, issues: 0 },
  notes: { watch: 0, notepad: false, thoughts: 0 },
};

describe("buildBrief", () => {
  it("has Needs you and By page with empty states", () => {
    const s = buildBrief(empty);
    expect(s.map((x) => x.id)).toEqual(["needs", "pages"]);
    expect(s.every((x) => x.items.length === 0)).toBe(true);
  });

  it("writes one line per page and leaves quiet pages out", () => {
    const lines = pageLines({
      ...empty,
      jobs: { found: 21, kept: 6, fetched: true, newRoles: 6 },
      cold: { sent: 10, to: ["A", "B", "C", "D", "E"], replies: ["Swym"], opens: 4 },
    }).map((l) => l.text);
    expect(lines).toEqual(["Jobs: the morning run found 21 roles, kept 6.", "Cold email: 10 sent to A, B, C and 2 more, 1 reply (Swym), 4 opens."]);
  });

  it("adds 'and N more' when needs overflow", () => {
    const s = buildBrief({ ...empty, needs: { items: [{ kind: "role", text: "6 new roles to start or skip", href: "/jobs", cta: "Jobs" }], more: 2 } });
    expect(s[0].items.map((i) => i.text)).toEqual(["6 new roles to start or skip", "and 2 more"]);
  });
});

describe("istDay", () => {
  it("rolls to the next IST day after 18:30 UTC", () => {
    expect(istDay(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10");
  });
});
