export const NOTE_SIZE = 128; // canvas units; matches --note-size
export const NOTE_MIN = NOTE_SIZE * 0.75;
export const NOTE_MAX = NOTE_SIZE * 3;
export type Point = { x: number; y: number };
/** A note's top-left corner and optional size (null or missing = base size). */
export type Box = Point & { w?: number | null; h?: number | null };
export type Frame = { id: string; x: number; y: number; w: number; h: number };

export const noteW = (b: Box) => b.w ?? NOTE_SIZE;
export const noteH = (b: Box) => b.h ?? NOTE_SIZE;

const overlaps = (a: Box, b: Box) => a.x < b.x + noteW(b) && b.x < a.x + noteW(a) && a.y < b.y + noteH(b) && b.y < a.y + noteH(a);

/** A spot near `centre` (a top-left corner) where a base-size note overlaps no other, scanning outward in rings. */
export function freeSpot(notes: Box[], centre: Point, rng: () => number): Point {
  const step = NOTE_SIZE / 2;
  for (let ring = 0; ring <= 40; ring++) {
    const candidates: Point[] = [];
    for (let dx = -ring; dx <= ring; dx++)
      for (let dy = -ring; dy <= ring; dy++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) candidates.push({ x: centre.x + dx * step, y: centre.y + dy * step });
    // Shuffle the ring so repeated adds do not always pick the same side.
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const c of candidates) if (!notes.some((n) => overlaps(c, n))) return c;
  }
  return { x: centre.x + (rng() - 0.5) * NOTE_SIZE, y: centre.y + (rng() - 0.5) * NOTE_SIZE };
}

/** The frame containing a note's centre, or null. Later frames win when frames overlap. */
export function snapIntoGroup(note: Box, frames: Frame[]): string | null {
  const cx = note.x + noteW(note) / 2;
  const cy = note.y + noteH(note) / 2;
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    if (cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h) return f.id;
  }
  return null;
}
