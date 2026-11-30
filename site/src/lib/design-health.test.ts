import { describe, expect, it } from "vitest";
import { mergeRuns } from "./design-health";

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
