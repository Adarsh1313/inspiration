import { describe, expect, it } from "vitest";
import { daysOld, newTabSections, staleUndecided, type NewRole } from "./new-tab";

const now = new Date("2026-12-06T06:00:00Z");
const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
const r = (id: string, o: Partial<NewRole>): NewRole & { id: string } => ({ id, triage: "new", found_at: ago(1), skipped_at: null, exp_bucket: "junior", ...o });

describe("newTabSections", () => {
  const roles = [
    r("fresh", { found_at: ago(2) }),
    r("fresher", { found_at: ago(1) }),
    r("old", { found_at: ago(24 * 3) }),
    r("older", { found_at: ago(24 * 9) }),
    r("senior", { exp_bucket: "senior" }),
    r("yes", { triage: "yes" }),
    r("skip-new", { triage: "no", skipped_at: ago(5) }),
    r("skip-old", { triage: "no", skipped_at: ago(24 * 31) }),
    r("hidden-no", { triage: "no", skipped_at: null }),
  ];
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
  it("splits undecided roles by age, oldest at the bottom", () => {
    const s = newTabSections(roles, now);
    expect(ids(s.today)).toEqual(["fresher", "fresh"]);
    expect(ids(s.deciding)).toEqual(["old", "older"]);
  });
  it("keeps skips for 30 days and holds senior roles back unless asked", () => {
    const s = newTabSections(roles, now);
    expect(ids(s.skipped)).toEqual(["skip-new"]);
    expect(s.senior).toBe(1);
    expect(ids(newTabSections(roles, now, { senior: true }).today)).toContain("senior");
  });
  it("finds undecided roles 7+ days old", () => {
    expect(ids(staleUndecided(roles, now))).toEqual(["older"]);
    expect(daysOld(roles[3], now)).toBe(9);
  });
});
