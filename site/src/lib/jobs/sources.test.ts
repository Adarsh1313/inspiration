import { describe, expect, it } from "vitest";
import { dropHint, latestPerSource, sourceLine, type SourceRun } from "./sources";

const r = (o: Partial<SourceRun>): SourceRun => ({ source: "greenhouse", seen: 100, opened: 100, blocked: 0, has_date: 100, has_experience: 5, passed: 4, shortlisted: 0, note: "", created_at: "2026-12-05T00:00:00Z", ...o });

describe("sources panel", () => {
  it("takes the newest row per source", () => {
    const l = latestPerSource([r({ passed: 1, created_at: "2026-12-01T00:00:00Z" }), r({ passed: 7 }), r({ source: "yc", seen: 10, passed: 0 })]);
    expect(l.find((x) => x.source === "greenhouse")).toMatchObject({ passed: 7, runs: 2 });
    expect(l).toHaveLength(2);
  });
  it("formats the line and hints to drop a source after three empty runs", () => {
    const l = latestPerSource([r({ passed: 0, created_at: "2026-12-05" }), r({ passed: 0, created_at: "2026-12-03" }), r({ passed: 0, created_at: "2026-12-01" })])[0];
    expect(dropHint(l)).toBe(true);
    expect(sourceLine(r({ blocked: 3 }) as never)).toBe("4 kept / 100 seen · 3 blocked · 100 dated");
  });
});
