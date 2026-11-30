import type { Rect } from "./camera";
import type { Point } from "./placement";

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export type ResizeLimits = {
  minW: number;
  minH: number;
  maxW?: number;
  maxH?: number;
  /** A box the result must keep inside it (a frame's notes). */
  contain?: Rect | null;
};

/** Drag one of the eight handles by `d` (canvas units). The opposite edge or corner stays fixed. */
export function resizeBox(box: Rect, handle: Handle, d: Point, limits: ResizeLimits): Rect {
  const west = handle.includes("w");
  const east = handle.includes("e");
  const north = handle.includes("n");
  const south = handle.includes("s");

  let left = box.x + (west ? d.x : 0);
  let right = box.x + box.w + (east ? d.x : 0);
  let top = box.y + (north ? d.y : 0);
  let bottom = box.y + box.h + (south ? d.y : 0);

  const fit = (size: number, min: number, max = Infinity) => Math.min(max, Math.max(min, size));
  const w = fit(right - left, limits.minW, limits.maxW);
  const h = fit(bottom - top, limits.minH, limits.maxH);
  if (west) left = right - w;
  else right = left + w;
  if (north) top = bottom - h;
  else bottom = top + h;

  const c = limits.contain;
  if (c) {
    if (west) left = Math.min(left, c.x);
    if (east) right = Math.max(right, c.x + c.w);
    if (north) top = Math.min(top, c.y);
    if (south) bottom = Math.max(bottom, c.y + c.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export const HANDLE_CURSOR: Record<Handle, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};
