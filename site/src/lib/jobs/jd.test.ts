import { describe, expect, it } from "vitest";
import { jdBlocks } from "./jd";
import { yearsInfo } from "./pipeline";

describe("jdBlocks", () => {
  it("splits paragraphs and bullets", () => {
    const b = jdBlocks("About us\nWe build things.\n\nYou will:\n- Write specs\n- Talk to users\n\nApply now");
    expect(b).toEqual([
      { kind: "p", text: "About us We build things." },
      { kind: "p", text: "You will:" },
      { kind: "ul", items: ["Write specs", "Talk to users"] },
      { kind: "p", text: "Apply now" },
    ]);
  });
  it("handles empty input", () => expect(jdBlocks(null)).toEqual([]));
});

describe("yearsInfo", () => {
  it("reads ranges", () => {
    expect(yearsInfo("0-2")).toEqual({ label: "0–2 yrs", stretch: false });
    expect(yearsInfo("1-3")).toEqual({ label: "1–3 yrs", stretch: true });
    expect(yearsInfo("1")).toEqual({ label: "1 yr", stretch: false });
    expect(yearsInfo("3+")).toEqual({ label: "3+ yrs", stretch: true });
  });
  it("reads freshers and blanks", () => {
    expect(yearsInfo("Freshers")?.stretch).toBe(false);
    expect(yearsInfo("")).toBeNull();
    expect(yearsInfo("senior")).toBeNull();
  });
});
