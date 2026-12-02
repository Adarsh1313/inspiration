import { describe, expect, it } from "vitest";
import { isSettled } from "./settled";

const now = new Date("2026-12-02T10:00:00Z");

describe("isSettled", () => {
  it("needs text", () => {
    expect(isSettled({ text: "", updated_at: "2026-12-01T00:00:00Z" }, now)).toBe(false);
    expect(isSettled({ text: "  \n", updated_at: "2026-12-01T00:00:00Z" }, now)).toBe(false);
  });
  it("needs 60 quiet minutes", () => {
    expect(isSettled({ text: "x", updated_at: "2026-12-02T09:30:00Z" }, now)).toBe(false);
    expect(isSettled({ text: "x", updated_at: "2026-12-02T08:59:00Z" }, now)).toBe(true);
  });
  it("counts once the day has ended", () => {
    expect(isSettled({ text: "x", updated_at: "2026-12-02T09:55:00Z" }, now, "2026-12-01")).toBe(true);
    expect(isSettled({ text: "x", updated_at: "2026-12-02T09:55:00Z" }, now, "2026-12-02")).toBe(false);
  });
});
