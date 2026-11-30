import { describe, expect, it } from "vitest";
import { addDays, chipsFor, groupDay, monthGrid, monthTitle, rangeFor, shiftMonth, weekDays, weekStart, type CalEvent } from "./calendar";

describe("calendar", () => {
  it("weeks start on Monday", () => {
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // a Sunday
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekDays("2026-12-03")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  });

  it("month grid is 6x7 and covers the month", () => {
    const g = monthGrid("2026-12");
    expect(g).toHaveLength(6);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0][0]).toBe("2026-11-30");
    expect(g.flat()).toContain("2026-12-31");
  });

  it("shifts months across years and titles them", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthTitle("2026-12")).toBe("December 2026");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("chipsFor leaves room for +n more", () => {
    expect(chipsFor([1, 2, 3], 3)).toEqual({ shown: [1, 2, 3], more: 0 });
    expect(chipsFor([1, 2, 3, 4, 5], 3)).toEqual({ shown: [1, 2], more: 3 });
  });

  it("groupDay orders categories and statuses", () => {
    const e = (id: string, category: CalEvent["category"], status: CalEvent["status"], at = "2026-12-01T10:00:00Z"): CalEvent => ({ id, at, day: "2026-12-01", category, title: id, status, url: null, detail: null });
    const g = groupDay([e("a", "runs", "failed"), e("b", "jobs", "queued"), e("c", "jobs", "done"), e("d", "runs", "done")]);
    expect(g.map((x) => x.category)).toEqual(["jobs", "runs"]);
    expect(g[0].statuses.map((s) => s.status)).toEqual(["done", "queued"]);
    expect(g[1].statuses.map((s) => s.status)).toEqual(["done", "failed"]);
  });

  it("rangeFor covers the visible days", () => {
    expect(rangeFor("day", "2026-12-03")).toEqual({ from: "2026-12-03", to: "2026-12-03" });
    expect(rangeFor("week", "2026-12-03")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(rangeFor("month", "2026-12-15").from).toBe("2026-11-30");
  });
});
