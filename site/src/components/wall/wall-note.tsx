"use client";

import { useEffect, useRef, useState } from "react";
import { Pin, Send, Trash2 } from "lucide-react";
import { WALL_COLOURS } from "@/lib/wall/colour";
import { NOTE_MAX, NOTE_MIN, noteH, noteW, type Point } from "@/lib/wall/placement";
import { HANDLES, HANDLE_CURSOR, resizeBox, type Handle } from "@/lib/wall/resize";
import type { Rect } from "@/lib/wall/camera";
import type { WallNote } from "@/lib/wall/model";
import { LIGHT_LABEL, type Light } from "@/lib/wall/lights";

const DEBOUNCE_MS = 500;
const DRAG_THRESHOLD = 4;

export type Flight = { x: number; y: number; rotation: number; scale: number };

type Props = {
  note: WallNote;
  /** Where its Send to Claude request stands. */
  light?: Light | null;
  /** Camera zoom: screen pixels per canvas unit. */
  zoom: number;
  isNew: boolean;
  selected: boolean;
  /** Only one selected note shows resize handles. */
  showHandles: boolean;
  flight?: Flight;
  /** Live offset while the selection this note belongs to is dragged by another note. */
  dragOffset?: Point | null;
  onPatch: (id: string, changes: Partial<WallNote>) => void;
  onDelete: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onDragMove: (id: string, d: Point) => void;
  onDragEnd: (id: string, d: Point) => void;
  onEditing: (editing: boolean) => void;
};

export function WallNoteView({ note, light, zoom, isNew, selected, showHandles, flight, dragOffset, onPatch, onDelete, onSelect, onDragMove, onDragEnd, onEditing }: Props) {
  const [text, setText] = useState(note.text);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(isNew);
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState(false);
  const [box, setBox] = useState<Rect | null>(null); // live box while resizing

  const area = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<{ startX: number; startY: number; moved: boolean; additive: boolean; wasSelected: boolean } | null>(null);
  const resize = useRef<{ handle: Handle; startX: number; startY: number; from: Rect } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const unsaved = useRef<string | null>(null);
  const patchRef = useRef(onPatch);
  patchRef.current = onPatch;

  useEffect(() => {
    if (editing) {
      onEditing(true);
      area.current?.focus();
    }
  }, [editing, onEditing]);

  useEffect(() => {
    if (!selected) setPicking(false);
  }, [selected]);

  // Flush text typed in the last debounce window if this note unmounts.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (unsaved.current !== null) patchRef.current(note.id, { text: unsaved.current });
    },
    [note.id],
  );

  function typed(next: string) {
    setText(next);
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      unsaved.current = null;
      onPatch(note.id, { text: next });
    }, DEBOUNCE_MS);
  }

  function endEditing() {
    setEditing(false);
    onEditing(false);
    if (unsaved.current !== null) {
      clearTimeout(timer.current);
      onPatch(note.id, { text: unsaved.current });
      unsaved.current = null;
    }
  }

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (editing || e.button !== 0 || (e.target as HTMLElement).closest("button, .note-handle")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const additive = e.shiftKey;
    drag.current = { startX: e.clientX, startY: e.clientY, moved: false, additive, wasSelected: selected };
    // Pressing an unselected note selects it now, so a drag moves just it (or adds it with Shift).
    if (!selected) onSelect(note.id, additive);
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.moved = true;
    setDragging(true);
    onDragMove(note.id, { x: dx / zoom, y: dy / zoom });
  }

  function up(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    setDragging(false);
    if (d.moved) onDragEnd(note.id, { x: (e.clientX - d.startX) / zoom, y: (e.clientY - d.startY) / zoom });
    // A click on an already selected note: Shift removes it, otherwise it becomes the only selection.
    else if (d.wasSelected) onSelect(note.id, d.additive);
  }

  function handleDown(e: React.PointerEvent<HTMLDivElement>, handle: Handle) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resize.current = { handle, startX: e.clientX, startY: e.clientY, from: { x: note.x, y: note.y, w: noteW(note), h: noteH(note) } };
  }

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const r = resize.current;
    if (!r) return;
    const d = { x: (e.clientX - r.startX) / zoom, y: (e.clientY - r.startY) / zoom };
    setBox(resizeBox(r.from, r.handle, d, { minW: NOTE_MIN, minH: NOTE_MIN, maxW: NOTE_MAX, maxH: NOTE_MAX }));
  }

  function handleUp() {
    const r = resize.current;
    resize.current = null;
    if (!r || !box) return;
    const b = box;
    setBox(null);
    onPatch(note.id, { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
  }

  // Position comes from props except while dragging or resizing, so nothing blinks back after a drop or a tidy.
  const x = flight?.x ?? box?.x ?? note.x + (dragOffset?.x ?? 0);
  const y = flight?.y ?? box?.y ?? note.y + (dragOffset?.y ?? 0);
  const w = box?.w ?? noteW(note);
  const h = box?.h ?? noteH(note);
  const rotation = flight?.rotation ?? note.rotation;
  const scale = flight?.scale ?? 1;
  const moving = dragging || !!dragOffset;
  const lifted = moving || (flight !== undefined && scale > 1);

  return (
    <div
      className="note"
      data-dragging={moving}
      data-editing={editing}
      data-selected={selected}
      data-flying={flight !== undefined}
      style={{
        width: w,
        height: h,
        transform: `translate(${x}px, ${y}px) rotate(${rotation}deg)`,
        zIndex: (note.pinned ? 10000 : 0) + note.z + (moving ? 100000 : 0),
      }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === "F2")) {
          e.preventDefault();
          setEditing(true);
        }
      }}
      onDoubleClick={() => !editing && setEditing(true)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
        onDragEnd(note.id, { x: 0, y: 0 });
      }}
    >
      <div
        className={isNew ? "note-body is-new" : "note-body"}
        data-colour={note.colour}
        data-lifted={lifted}
        style={flight ? { transform: `scale(${scale})` } : undefined}
      >
        {note.pinned && <Pin className="note-pin-mark" size={12} strokeWidth={1.5} aria-label="Pinned" />}
        <textarea
          ref={area}
          className="note-text"
          value={text}
          readOnly={!editing}
          tabIndex={editing ? 0 : -1}
          onChange={(e) => typed(e.target.value)}
          onBlur={endEditing}
          placeholder={editing ? "Write a thought…" : ""}
          aria-label="Note text"
        />
        <div className="note-actions">
          {picking ? (
            <div className="swatches" role="group" aria-label="Colour">
              {WALL_COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="swatch"
                  data-colour={c}
                  aria-label={c}
                  aria-pressed={note.colour === c}
                  onClick={() => {
                    onPatch(note.id, { colour: c });
                    setPicking(false);
                  }}
                />
              ))}
            </div>
          ) : (
            <>
              <button type="button" className="icon-btn" aria-label="Colour" aria-expanded={false} onClick={() => setPicking(true)}>
                <span className="swatch" data-colour={note.colour} aria-hidden="true" />
              </button>
              <button type="button" className="icon-btn" aria-label={note.pinned ? "Unpin" : "Pin"} aria-pressed={note.pinned} onClick={() => onPatch(note.id, { pinned: !note.pinned })}>
                <Pin size={14} strokeWidth={1.5} />
              </button>
              {confirming ? (
                <button type="button" className="icon-btn danger" onClick={() => onDelete(note.id)} onBlur={() => setConfirming(false)} autoFocus>
                  Delete?
                </button>
              ) : (
                <button type="button" className="icon-btn" aria-label="Delete" onClick={() => setConfirming(true)}>
                  <Trash2 size={14} strokeWidth={1.5} />
                </button>
              )}
              {note.sent_at && (
                <span className="note-sent" title={light ? LIGHT_LABEL[light] : "Sent to Claude"} data-light={light ?? undefined}>
                  <Send size={12} strokeWidth={1.5} aria-hidden="true" /> {light ? LIGHT_LABEL[light] : "Sent"}
                </span>
              )}
            </>
          )}
        </div>
      </div>
      {showHandles &&
        !editing &&
        HANDLES.map((hd) => (
          <div
            key={hd}
            className="note-handle"
            data-handle={hd}
            style={{ cursor: HANDLE_CURSOR[hd] }}
            aria-hidden="true"
            onPointerDown={(e) => handleDown(e, hd)}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerCancel={() => {
              resize.current = null;
              setBox(null);
            }}
          />
        ))}
    </div>
  );
}
