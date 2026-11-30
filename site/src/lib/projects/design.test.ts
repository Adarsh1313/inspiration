import { describe, expect, it } from "vitest";
import { addAvoid, BLOCK_END, BLOCK_START, parseLines, replaceBlock, wantsAvoidBlock } from "./design";

describe("wants / avoid", () => {
  it("parseLines trims, drops bullets, blanks and case duplicates", () => {
    expect(parseLines("- Calm motion\n\n calm motion \n* Big serif")).toEqual(["Calm motion", "Big serif"]);
  });

  it("addAvoid skips a reason already listed", () => {
    expect(addAvoid(["Neon gradients"], "neon gradients")).toEqual(["Neon gradients"]);
    expect(addAvoid([], "Too busy")).toEqual(["Too busy"]);
  });

  it("wantsAvoidBlock lists both, with a placeholder when empty", () => {
    const b = wantsAvoidBlock(["Calm"], []);
    expect(b.startsWith(BLOCK_START)).toBe(true);
    expect(b.endsWith(BLOCK_END)).toBe(true);
    expect(b).toContain("- Calm");
    expect(b).toContain("- (none yet)");
  });

  it("replaceBlock appends once, then replaces in place and keeps other text", () => {
    const first = replaceBlock("# Design\n\nIntro.\n", wantsAvoidBlock(["A"], []));
    expect(first).toMatch(/^# Design\n\nIntro\.\n\n<!-- hub:wants-avoid -->/);
    const second = replaceBlock(first + "\n## After\n", wantsAvoidBlock(["B"], ["C"]));
    expect(second).toContain("- B");
    expect(second).not.toContain("- A");
    expect(second).toContain("## After");
    expect(second.match(/<!-- hub:wants-avoid -->/g)).toHaveLength(1);
  });
});
