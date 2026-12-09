import { describe, expect, it } from "vitest";
import { buildNeeds, names } from "./needs";

describe("buildNeeds", () => {
  it("ranks replies, drafts, roles, loops and caps at 5", () => {
    const r = buildNeeds({
      replies: [{ who: "Arvind", subject: "S" }, { who: "Bea", subject: "T" }],
      drafts: [{ company: "X" }, { company: "Y" }],
      roles: 6,
      loops: [{ title: "a", project: "P", url: null }, { title: "b", project: "P", url: null }, { title: "c", project: "P", url: null }],
    });
    expect(r.items.map((i) => i.kind)).toEqual(["reply", "reply", "draft", "role", "loop"]);
    expect(r.more).toBe(2);
  });
  it("caps names at 3", () => expect(names(["a", "b", "c", "d"])).toBe("a, b, c and 1 more"));
});
