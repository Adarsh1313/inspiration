"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import type { Point } from "@/lib/wall/placement";
import type { Rect } from "@/lib/wall/camera";
import { HANDLES, HANDLE_CURSOR, resizeBox, type Handle } from "@/lib/wall/resize";
import type { WallGroup } from "@/lib/wall/model";

const MIN_W = 240;
const MIN_H = 160;
const DRAG_THRESHOLD = 4;

type Props = {
  group: WallGroup;
  zoom: number;
  selected: boolean;
  /** Bounding box of this group's notes: the frame cannot shrink past it. */
  contain: Rect | null;
  /** Live offset while this frame or its notes are being moved by a drag. */
  offset: Point | null;
  autoFocus: boolean;
  /** While a tidy runs: how many label characters to show, and a key that restarts the outline trace. */
  typedChars?: number;
  traceKey?: number;
  onSelect: (id: string) => void;
  onDragStart: (id: string) => void;
  onDrag: (id: string, dx: number, dy: number) => void;
  onDragEnd: (id: string, dx: number, dy: number) => void;
  onResize: (id: string, box: Rect) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

export function WallFrame({ group, zoom, selected, contain, offset, autoFocus, typedChars, traceKey, onSelect, onDragStart, onDrag, onDragEnd, onResize, onRename, onDelete }: Props) {
  const [name, setName] = useState(group.name);
  const [box, setBox] = useState<Rect | null>(null); // live box while resizing
  const [confirming, setConfirming] = useState(false);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const resize = useRef<{ handle: Handle; x: number; y: number; from: Rect } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setName(group.name), [group.name]);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  function bar(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    // The name field edits on a press only once the group is selected; until then a press selects or drags.
    if ((e.target as HTMLElement).closest("input") && selected) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  }

  function barMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) onDragStart(group.id);
    d.moved = true;
    onDrag(group.id, dx / zoom, dy / zoom);
  }

  function barUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) onDragEnd(group.id, (e.clientX - d.x) / zoom, (e.clientY - d.y) / zoom);
    else if (selected) input.current?.focus();
    else onSelect(group.id);
  }

  function handleDown(e: React.PointerEvent<HTMLDivElement>, handle: Handle) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resize.current = { handle, x: e.clientX, y: e.clientY, from: { x: group.x, y: group.y, w: group.w, h: group.h } };
  }

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const r = resize.current;
    if (!r) return;
    const d = { x: (e.clientX - r.x) / zoom, y: (e.clientY - r.y) / zoom };
    setBox(resizeBox(r.from, r.handle, d, { minW: MIN_W, minH: MIN_H, contain }));
  }

  function handleUp() {
    const r = resize.current;
    resize.current = null;
    if (!r || !box) return;
    const b = box;
    setBox(null);
    onResize(group.id, { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) });
  }

  const x = box?.x ?? group.x + (offset?.x ?? 0);
  const y = box?.y ?? group.y + (offset?.y ?? 0);
  const w = box?.w ?? group.w;
  const h = box?.h ?? group.h;
  const shown = typedChars === undefined ? name : name.slice(0, typedChars);

  return (
    <div className="wall-frame" data-moving={offset !== null} data-selected={selected} style={{ left: x, top: y, width: w, height: h }}>
      {traceKey !== undefined && (
        <svg key={traceKey} className="frame-trace" aria-hidden="true">
          <rect x="0" y="0" width="100%" height="100%" rx="12" pathLength="1" />
        </svg>
      )}
      <div className="wall-frame-bar" onPointerDown={bar} onPointerMove={barMove} onPointerUp={barUp} onPointerCancel={() => { drag.current = null; onDragEnd(group.id, 0, 0); }}>
        {typedChars === undefined ? (
          <input
            ref={input}
            className="wall-frame-name"
            value={name}
            placeholder="Name this group"
            aria-label="Group name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== group.name && onRename(group.id, name.trim())}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
        ) : (
          <span className="wall-frame-name">{shown}</span>
        )}
        {confirming ? (
          <button type="button" className="icon-btn danger" onClick={() => onDelete(group.id)} onBlur={() => setConfirming(false)} autoFocus>
            Delete group?
          </button>
        ) : (
          <button type="button" className="icon-btn" aria-label="Delete group" onClick={() => setConfirming(true)}>
            <Trash2 size={14} strokeWidth={1.5} />
          </button>
        )}
      </div>
      {HANDLES.map((hd) => (
        <div
          key={hd}
          className="frame-handle"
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
