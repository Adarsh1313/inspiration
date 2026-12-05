import { describe, expect, it } from "vitest";
import { addBusinessDays, businessDaysBetween } from "./business-days";

// IST noon = 06:30 UTC. 2026-12-04 is a Friday.
const ist = (date: string) => `${date}T06:30:00Z`;

describe("businessDaysBetween", () => {
  it("counts weekdays after the start up to the end", () => {
    expect(businessDaysBetween(ist("2026-12-01"), ist("2026-12-01"))).toBe(0);
    expect(businessDaysBetween(ist("2026-12-01"), ist("2026-12-04"))).toBe(3); // Tue → Fri
    expect(businessDaysBetween(ist("2026-12-04"), ist("2026-12-07"))).toBe(1); // Fri → Mon
    expect(businessDaysBetween(ist("2026-12-05"), ist("2026-12-06"))).toBe(0); // Sat → Sun
    expect(businessDaysBetween(ist("2026-12-01"), ist("2026-12-15"))).toBe(10);
    expect(businessDaysBetween(ist("2026-12-07"), ist("2026-12-01"))).toBe(0);
  });
  it("uses the IST date, not UTC", () => {
    // 2026-12-04 20:00 UTC is already Saturday 01:30 IST.
    expect(businessDaysBetween(ist("2026-12-03"), "2026-12-04T20:00:00Z")).toBe(1);
  });
});

describe("addBusinessDays", () => {
  it("skips weekends", () => {
    expect(addBusinessDays(ist("2026-12-04"), 1).toISOString()).toBe(ist("2026-12-07") .replace("Z", ".000Z"));
    expect(addBusinessDays(ist("2026-12-01"), 3).toISOString()).toBe(ist("2026-12-04").replace("Z", ".000Z"));
  });
  it("round-trips with businessDaysBetween", () => {
    for (const n of [0, 1, 3, 9, 10]) expect(businessDaysBetween(ist("2026-12-02"), addBusinessDays(ist("2026-12-02"), n))).toBe(n);
  });
});
