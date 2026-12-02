import { describe, expect, it } from "vitest";
import { briefHtml, briefText, buildBrief, istDay, type BriefData } from "./brief";

const empty: BriefData = {
  inbox: [], pendingRequests: 0, pendingPicks: [], followUps: [], runs: [], draftsMade: 0, nudgesDrafted: 0, issuesOpened: [],
  opens: [], replies: [], health: { issues: 0, ranAt: null }, watchSaved: 0, watchNotes: 0, thoughtsAdded: 0, yesterday: [],
};

describe("buildBrief", () => {
  it("has six sections with empty states", () => {
    const s = buildBrief(empty);
    expect(s.map((x) => x.id)).toEqual(["needs", "overnight", "cold-email", "design", "notes", "yesterday"]);
    expect(s.every((x) => x.items.length === 0)).toBe(true);
  });

  it("fills needs-you, overnight, cold email and yesterday", () => {
    const s = buildBrief({
      ...empty,
      inbox: [{ id: "1", company: "Jar", role: "APM" }],
      pendingRequests: 2,
      followUps: [{ recipient: "a@x.co", subject: "Hi" }],
      runs: [{ kind: "find-jobs", status: "done" }, { kind: "draft-all", status: "failed" }],
      replies: [{ recipient: "b@y.co", subject: "Re: Hi" }],
      health: { issues: 3, ranAt: "2026-12-01" },
      yesterday: [{ category: "jobs", status: "done", title: "a" }, { category: "jobs", status: "failed", title: "Draft all failed" }],
    });
    const by = Object.fromEntries(s.map((x) => [x.id, x.items.map((i) => i.text)]));
    expect(by.needs).toEqual(["1 new role in the jobs Inbox: Jar", "2 Claude requests waiting for approval", "Follow up with 1 person: a@x.co"]);
    expect(by.overnight[0]).toBe("2 runs, 1 failed (draft-all)");
    expect(by["cold-email"][0]).toBe("Reply from b@y.co: Re: Hi");
    expect(by.design[0]).toBe("3 card issues in the library");
    expect(by.yesterday).toEqual(["jobs 2", "Failed: Draft all failed"]);
  });
});

describe("rendering", () => {
  it("escapes text in HTML and makes hub links absolute", () => {
    const s = buildBrief({ ...empty, inbox: [{ id: "1", company: "<script>", role: "x" }] });
    const html = briefHtml(s, "2026-12-05", "https://hub.example");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('href="https://hub.example/jobs?tab=inbox"');
    expect(briefText(s, "2026-12-05", "https://hub.example")).toContain("(https://hub.example/jobs?tab=inbox)");
  });

  it("istDay uses India time", () => {
    expect(istDay(new Date("2026-12-04T19:00:00Z"))).toBe("2026-12-05");
    expect(istDay(new Date("2026-12-04T18:00:00Z"))).toBe("2026-12-04");
  });
});

describe("buildBrief from the Command center read", () => {
  it("shows only the top waiting items with their age, not every pending list", () => {
    const s = buildBrief({ ...empty, pendingRequests: 4, waiting: [{ text: "Jobs: Approve 3 roles", href: "/jobs?tab=inbox", ageDays: 3 }] });
    const needs = s.find((x) => x.id === "needs")!;
    expect(needs.items[0]).toMatchObject({ text: "Jobs: Approve 3 roles (waiting 3 days)", tone: "warn" });
    expect(needs.items.some((i) => i.text.includes("Claude request"))).toBe(false);
  });
});
