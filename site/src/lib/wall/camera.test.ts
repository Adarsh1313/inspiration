import { describe, expect, it } from "vitest";
import { canvasToScreen, fitBounds, MAX_ZOOM, MIN_ZOOM, panBy, screenToCanvas, zoomAt, type Camera } from "./camera";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("camera", () => {
  const cam: Camera = { x: 40, y: -20, z: 1.5 };

  it("round-trips screen and canvas points", () => {
    const p = { x: 123, y: 456 };
    const back = canvasToScreen(cam, screenToCanvas(cam, p));
    close(back.x, p.x);
    close(back.y, p.y);
  });

  it("zoomAt keeps the canvas point under the cursor fixed", () => {
    const p = { x: 300, y: 200 };
    const before = screenToCanvas(cam, p);
    const after = screenToCanvas(zoomAt(cam, p, 1.7), p);
    close(after.x, before.x);
    close(after.y, before.y);
  });

  it("zoomAt clamps between 25% and 400%", () => {
    expect(zoomAt(cam, { x: 0, y: 0 }, 100).z).toBe(MAX_ZOOM);
    expect(zoomAt(cam, { x: 0, y: 0 }, 0.001).z).toBe(MIN_ZOOM);
  });

  it("panBy moves by screen pixels", () => {
    expect(panBy(cam, 10, 5)).toEqual({ x: 50, y: -15, z: 1.5 });
  });

  it("fitBounds shows every box inside the padded viewport", () => {
    const boxes = [
      { x: -500, y: 100, w: 128, h: 128 },
      { x: 2400, y: 1800, w: 300, h: 200 },
    ];
    const vp = { width: 1000, height: 600 };
    const c = fitBounds(boxes, vp, 40);
    for (const b of boxes) {
      const tl = canvasToScreen(c, b);
      const br = canvasToScreen(c, { x: b.x + b.w, y: b.y + b.h });
      expect(tl.x).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(tl.y).toBeGreaterThanOrEqual(0);
      expect(br.x).toBeLessThanOrEqual(960 + 1e-6);
      expect(br.y).toBeLessThanOrEqual(600);
    }
  });

  it("fitBounds never zooms past 100% and returns home when empty", () => {
    expect(fitBounds([{ x: 0, y: 0, w: 10, h: 10 }], { width: 1000, height: 600 }, 40).z).toBe(1);
    expect(fitBounds([], { width: 1000, height: 600 }, 40)).toEqual({ x: 0, y: 0, z: 1 });
  });
});
