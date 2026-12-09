import { describe, expect, it } from "vitest";
import { DEFAULT_PAUSED, parsePaused } from "./tabs";

describe("parsePaused", () => {
  it("defaults to To be filtered and Companies", () => expect(parsePaused(undefined)).toEqual(DEFAULT_PAUSED));
  it("keeps only known tabs, in tab order", () => expect(parsePaused(["companies", "bogus", "new"])).toEqual(["new", "companies"]));
  it("an empty list means everything is Working", () => expect(parsePaused([])).toEqual([]));
});
