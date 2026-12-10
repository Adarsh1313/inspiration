import { describe, expect, it } from "vitest";
import { buildRuns } from "./runs";

describe("buildRuns", () => {
  it("shows a missed jobs fetch in failed state after the 5:45 window", () => {
    const rows = buildRuns([], null, null, new Date("2026-12-09T03:00:00Z")); // 8:30 IST
    expect(rows.find((r) => r.label === "Jobs fetch")?.state).toBe("failed");
  });
  it("is not missed before the window", () => {
    const rows = buildRuns([], null, null, new Date("2026-12-09T00:00:00Z")); // 5:30 IST
    expect(rows.find((r) => r.label === "Jobs fetch")?.state).toBe("none");
  });
  it("shows no-change rows for quiet runs and summarises a fetch", () => {
    const now = new Date("2026-12-09T03:00:00Z");
    const rows = buildRuns([], { at: "2026-12-09T01:00:00Z", seen: 21, kept: 6 }, null, now);
    expect(rows.find((r) => r.label === "Jobs fetch")?.result).toBe("21 found · 6 kept");
    expect(rows.find((r) => r.label === "Design")?.result).toBe("no change");
  });
});
