import type { Point } from "./placement";

/** Screen = canvas * z + (x, y). Screen points are relative to the wall viewport's top-left. */
export type Camera = { x: number; y: number; z: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Viewport = { width: number; height: number };

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;
export const HOME: Camera = { x: 0, y: 0, z: 1 };

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export function screenToCanvas(c: Camera, p: Point): Point {
  return { x: (p.x - c.x) / c.z, y: (p.y - c.y) / c.z };
}

export function canvasToScreen(c: Camera, p: Point): Point {
  return { x: p.x * c.z + c.x, y: p.y * c.z + c.y };
}

/** Zoom by `factor` around a screen point; the canvas point under it stays put. */
export function zoomAt(c: Camera, p: Point, factor: number): Camera {
  const z = clampZoom(c.z * factor);
  const at = screenToCanvas(c, p);
  return { x: p.x - at.x * z, y: p.y - at.y * z, z };
}

export function panBy(c: Camera, dx: number, dy: number): Camera {
  return { ...c, x: c.x + dx, y: c.y + dy };
}

/** A camera that shows every box with `padding` screen pixels around, never zoomed past 100%. */
export function fitBounds(boxes: Rect[], vp: Viewport, padding: number): Camera {
  if (boxes.length === 0) return HOME;
  const b = bounds(boxes);
  const z = clampZoom(Math.min(1, (vp.width - 2 * padding) / Math.max(1, b.w), (vp.height - 2 * padding) / Math.max(1, b.h)));
  return { x: vp.width / 2 - (b.x + b.w / 2) * z, y: vp.height / 2 - (b.y + b.h / 2) * z, z };
}

export function bounds(boxes: Rect[]): Rect {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
}

export function lerpCamera(a: Camera, b: Camera, t: number): Camera {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}
