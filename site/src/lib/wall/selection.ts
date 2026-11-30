import type { Rect } from "./camera";
import type { Point } from "./placement";

export type Selection = { notes: string[]; group: string | null };
export const EMPTY: Selection = { notes: [], group: null };
export const MAX_SEND_NOTES = 3;

/** The rectangle between two corners, in any drag direction. */
export function rectFrom(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** Ids of every box the marquee touches. */
export function marqueeHits(m: Rect, boxes: (Rect & { id: string })[]): string[] {
  return boxes.filter((b) => b.x < m.x + m.w && m.x < b.x + b.w && b.y < m.y + m.h && m.y < b.y + b.h).map((b) => b.id);
}

/** Click a note: plain click selects only it; additive (Shift) adds or removes it. Any group selection is dropped. */
export function toggle(sel: Selection, id: string, additive: boolean): Selection {
  if (!additive) return { notes: [id], group: null };
  return { notes: sel.notes.includes(id) ? sel.notes.filter((n) => n !== id) : [...sel.notes, id], group: null };
}

/** Send to Claude takes 1–3 notes, or exactly one group. */
export function canSend(sel: Selection): boolean {
  if (sel.group) return sel.notes.length === 0;
  return sel.notes.length >= 1 && sel.notes.length <= MAX_SEND_NOTES;
}

export const isEmpty = (sel: Selection) => sel.notes.length === 0 && sel.group === null;

export type SendNote = { id: string; text: string; group_id: string | null };
export type SendPayload = { note_ids: string[]; group_id: string | null; group_name: string | null; notes: { id: string; text: string }[] };

/** What a Send to Claude request carries: the selected notes, or every note in the selected group, with their text. */
export function sendPayload(sel: Selection, notes: SendNote[], groups: { id: string; name: string }[]): SendPayload {
  const picked = sel.group ? notes.filter((n) => n.group_id === sel.group) : sel.notes.map((id) => notes.find((n) => n.id === id)).filter((n): n is SendNote => !!n);
  return {
    note_ids: picked.map((n) => n.id),
    group_id: sel.group,
    group_name: sel.group ? (groups.find((g) => g.id === sel.group)?.name ?? null) : null,
    notes: picked.map((n) => ({ id: n.id, text: n.text })),
  };
}
