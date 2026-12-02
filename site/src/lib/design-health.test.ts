import { describe, expect, it } from "vitest";
import { fixableSlugs, groupIssues, mergeRuns } from "./design-health";

describe("mergeRuns", () => {
  it("lets a newer single-card run replace that card's issues", () => {
    const base = [
      { slug: "a", kind: "dead-link" as const, detail: "" },
      { slug: "b", kind: "not-enriched" as const, detail: "" },
    ];
    const out = mergeRuns(base, [{ scope: "b", issues: [] }, { scope: "c", issues: [{ slug: "c", kind: "missing-poster", detail: "" }] }]);
    expect(out.map((i) => `${i.slug}:${i.kind}`)).toEqual(["a:dead-link", "c:missing-poster"]);
  });
});

describe("health groups", () => {
  const issues = [
    { slug: "a", kind: "not-enriched", detail: "" },
    { slug: "b", kind: "dead-link", detail: "404" },
    { slug: "a", kind: "needs-review", detail: "" },
  ] as Parameters<typeof groupIssues>[0];
  it("orders groups and marks which Claude can fix", () => {
    expect(groupIssues(issues).map((g) => [g.kind, g.fix])).toEqual([["not-enriched", "claude"], ["needs-review", "claude"], ["dead-link", "manual"]]);
  });
  it("lists each fixable card once", () => expect(fixableSlugs(issues)).toEqual(["a"]));
});
