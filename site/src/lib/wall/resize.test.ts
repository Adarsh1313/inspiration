import { describe, expect, it } from "vitest";
import { HANDLES, resizeBox, type Handle } from "./resize";

const box = { x: 100, y: 100, w: 200, h: 200 };
const limits = { minW: 96, minH: 96, maxW: 384, maxH: 384 };

describe("resizeBox", () => {
  it.each(HANDLES)("keeps the opposite side fixed for %s", (h: Handle) => {
    const r = resizeBox(box, h, { x: 30, y: 30 }, limits);
    if (h.includes("w")) expect(r.x + r.w).toBe(300);
    if (h.includes("e")) expect(r.x).toBe(100);
    if (h.includes("n")) expect(r.y + r.h).toBe(300);
    if (h.includes("s")) expect(r.y).toBe(100);
    if (!h.includes("w") && !h.includes("e")) expect(r).toMatchObject({ x: 100, w: 200 });
    if (!h.includes("n") && !h.includes("s")) expect(r).toMatchObject({ y: 100, h: 200 });
  });

  it("grows from the dragged side", () => {
    expect(resizeBox(box, "se", { x: 40, y: 20 }, limits)).toEqual({ x: 100, y: 100, w: 240, h: 220 });
    expect(resizeBox(box, "nw", { x: -40, y: -20 }, limits)).toEqual({ x: 60, y: 80, w: 240, h: 220 });
  });

  it("respects min and max", () => {
    expect(resizeBox(box, "e", { x: -500, y: 0 }, limits).w).toBe(96);
    expect(resizeBox(box, "w", { x: 500, y: 0 }, limits)).toMatchObject({ x: 204, w: 96 });
    expect(resizeBox(box, "s", { x: 0, y: 900 }, limits).h).toBe(384);
  });

  it("never shrinks past the contained box", () => {
    const contain = { x: 150, y: 150, w: 100, h: 100 };
    const r = resizeBox(box, "nw", { x: 90, y: 90 }, { minW: 10, minH: 10, contain });
    expect(r).toEqual({ x: 150, y: 150, w: 150, h: 150 });
    const s = resizeBox(box, "se", { x: -150, y: -150 }, { minW: 10, minH: 10, contain });
    expect(s).toEqual({ x: 100, y: 100, w: 150, h: 150 });
  });
});
