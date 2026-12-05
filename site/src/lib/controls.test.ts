import { describe, expect, it } from "vitest";
import { CONTROL_AREAS, CONTROL_KINDS, lastRuns } from "./controls";
import { controlKeys, goHref, GO_TO } from "./shortcuts";
import HOW from "./how-it-works.json";

describe("controls", () => {
  it("keeps the newest run per kind", () => {
    expect(lastRuns([
      { kind: "fetch-jobs", status: "done", created_at: "2026-12-06T02:00:00Z", finished_at: "2026-12-06T02:05:00Z" },
      { kind: "fetch-jobs", status: "failed", created_at: "2026-12-05T02:00:00Z", finished_at: null },
    ])).toEqual({ "fetch-jobs": { at: "2026-12-06T02:05:00Z", status: "done" } });
  });
  it("every run button has a label", () => {
    for (const a of CONTROL_AREAS) for (const k of a.runs) expect(CONTROL_KINDS[k].label).toBeTruthy();
  });
});

describe("g-then-letter", () => {
  it("maps letters to pages and keys are unique", () => {
    expect(goHref("E")).toBe("/jobs/cold-email");
    expect(goHref("z")).toBeNull();
    expect(new Set(GO_TO.map((g) => g.key)).size).toBe(GO_TO.length);
  });
  it("a Controls block shows its go key first", () => {
    expect(controlKeys("jobs")[0]).toEqual({ keys: ["G", "J"], does: "Go to Jobs" });
    expect(controlKeys("jobs").map((k) => k.keys.join("+"))).toContain("Y");
  });
});

describe("how it works", () => {
  it("has one diagram per area and the cold-email and jobs rules", () => {
    expect(HOW.map((h) => h.page)).toEqual(["today", "jobs", "cold-email", "projects", "loops", "design", "watch", "thoughts"]);
    const text = (p: string) => JSON.stringify(HOW.find((h) => h.page === p));
    for (const rule of ["3 business days", "9 business days", "10 business days", "Max 2 nudges", "nothing sends itself"]) expect(text("cold-email")).toContain(rule);
    for (const rule of ["founders only", "Nothing sends itself"]) expect(text("jobs")).toContain(rule);
  });
});
