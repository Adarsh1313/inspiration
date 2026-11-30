import { describe, expect, it } from "vitest";
import { canSend, EMPTY, marqueeHits, rectFrom, sendPayload, toggle } from "./selection";

describe("selection", () => {
  it("rectFrom works in any drag direction", () => {
    expect(rectFrom({ x: 50, y: 10 }, { x: 10, y: 40 })).toEqual({ x: 10, y: 10, w: 40, h: 30 });
  });

  it("marqueeHits picks every note the marquee touches", () => {
    const boxes = [
      { id: "a", x: 0, y: 0, w: 100, h: 100 },
      { id: "b", x: 200, y: 0, w: 100, h: 100 },
      { id: "c", x: 0, y: 300, w: 100, h: 100 },
    ];
    expect(marqueeHits({ x: 90, y: 50, w: 120, h: 10 }, boxes)).toEqual(["a", "b"]);
    expect(marqueeHits({ x: 101, y: 101, w: 50, h: 50 }, boxes)).toEqual([]);
  });

  it("toggle: plain click selects one, Shift adds and removes", () => {
    const one = toggle(EMPTY, "a", false);
    expect(one).toEqual({ notes: ["a"], group: null });
    const two = toggle(one, "b", true);
    expect(two.notes).toEqual(["a", "b"]);
    expect(toggle(two, "a", true).notes).toEqual(["b"]);
    expect(toggle({ notes: [], group: "g" }, "a", true)).toEqual({ notes: ["a"], group: null });
  });

  it("canSend allows 1–3 notes or one group", () => {
    expect(canSend(EMPTY)).toBe(false);
    expect(canSend({ notes: ["a"], group: null })).toBe(true);
    expect(canSend({ notes: ["a", "b", "c"], group: null })).toBe(true);
    expect(canSend({ notes: ["a", "b", "c", "d"], group: null })).toBe(false);
    expect(canSend({ notes: [], group: "g" })).toBe(true);
  });
});

describe("sendPayload", () => {
  const notes = [
    { id: "a", text: "one", group_id: "g" },
    { id: "b", text: "two", group_id: null },
    { id: "c", text: "three", group_id: "g" },
  ];
  it("carries the selected notes in selection order", () => {
    expect(sendPayload({ notes: ["b", "a"], group: null }, notes, [])).toEqual({
      note_ids: ["b", "a"],
      group_id: null,
      group_name: null,
      notes: [{ id: "b", text: "two" }, { id: "a", text: "one" }],
    });
  });
  it("carries every note of a selected group with its name", () => {
    const p = sendPayload({ notes: [], group: "g" }, notes, [{ id: "g", name: "Ideas" }]);
    expect(p.note_ids).toEqual(["a", "c"]);
    expect(p.group_name).toBe("Ideas");
  });
});
