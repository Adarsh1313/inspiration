"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Frame, LayoutGrid, Maximize, Minus, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { browserClient } from "@/lib/supabase-browser";
import { nextColour } from "@/lib/wall/colour";
import { easeInOutCubic, prefersReducedMotion } from "@/lib/wall/motion";
import { HOME, fitBounds, lerpCamera, panBy, screenToCanvas, zoomAt, type Camera } from "@/lib/wall/camera";
import { NOTE_COLUMNS, type WallGroup, type WallNote } from "@/lib/wall/model";
import { NOTE_SIZE, freeSpot, noteH, noteW, snapIntoGroup, type Point } from "@/lib/wall/placement";
import { mulberry32 } from "@/lib/wall/rng";
import { flightAt, planDuration, planTidy, type FlightState } from "@/lib/wall/tidy";
import { WallFrame } from "./wall-frame";
import { WallNoteView } from "./wall-note";

const NEW_GROUP = { w: 596, h: 368 };
const TRACE_S = 0.5; // frame outline trace
const TYPE_CPS = 45; // label characters per second
const VIEW_KEY = "thoughts-camera";
const CLICK_SLOP = 4; // screen px a press may move and still count as a click
const FLY_MS = 240;
const FIT_PAD = 48;

type Gesture =
  | { kind: "pan"; id: number; x: number; y: number }
  | { kind: "press"; id: number; x: number; y: number; moved: boolean }
  | { kind: "pinch" };

export function Wall({ initialNotes, initialGroups }: { initialNotes: WallNote[]; initialGroups: WallGroup[] }) {
  const [notes, setNotes] = useState<WallNote[]>(initialNotes);
  const [groups, setGroups] = useState<WallGroup[]>(initialGroups);
  const [newId, setNewId] = useState<string | null>(null);
  const [newGroupId, setNewGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frameDrag, setFrameDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [flights, setFlights] = useState<Record<string, FlightState> | null>(null);
  const [tidyTime, setTidyTime] = useState<number | null>(null);
  const [traceKey, setTraceKey] = useState(0);

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const rng = useRef<() => number>(() => 0.5);
  const editingCount = useRef(0);
  const ignoreNextClick = useRef(false);
  const raf = useRef<number | undefined>(undefined);
  const busy = tidyTime !== null;

  const [camera, setCameraState] = useState<Camera>(HOME);
  const cameraRef = useRef(camera);
  const viewport = useRef<HTMLDivElement>(null);
  const flyRaf = useRef<number | undefined>(undefined);
  const gesture = useRef<Gesture | null>(null);
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number; mid: Point } | null>(null);
  const spaceHeld = useRef(false);
  const [panning, setPanning] = useState(false);

  const setCamera = useCallback((next: Camera | ((c: Camera) => Camera)) => {
    const value = typeof next === "function" ? next(cameraRef.current) : next;
    cameraRef.current = value;
    setCameraState(value);
  }, []);

  /** Move the camera now (cancelling any glide). */
  const jump = useCallback(
    (next: Camera | ((c: Camera) => Camera)) => {
      if (flyRaf.current) cancelAnimationFrame(flyRaf.current);
      flyRaf.current = undefined;
      setCamera(next);
    },
    [setCamera],
  );

  /** Glide to a camera (fit, 100%, +/-); instant under reduced motion. */
  const flyTo = useCallback(
    (target: Camera) => {
      if (flyRaf.current) cancelAnimationFrame(flyRaf.current);
      if (prefersReducedMotion()) return setCamera(target);
      const from = cameraRef.current;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / FLY_MS);
        setCamera(lerpCamera(from, target, easeInOutCubic(t)));
        flyRaf.current = t < 1 ? requestAnimationFrame(tick) : undefined;
      };
      flyRaf.current = requestAnimationFrame(tick);
    },
    [setCamera],
  );

  const viewportSize = useCallback(() => {
    const r = viewport.current?.getBoundingClientRect();
    return { width: r?.width ?? 0, height: r?.height ?? 0, left: r?.left ?? 0, top: r?.top ?? 0 };
  }, []);

  /** A screen point relative to the viewport. */
  const local = useCallback((clientX: number, clientY: number): Point => {
    const v = viewportSize();
    return { x: clientX - v.left, y: clientY - v.top };
  }, [viewportSize]);

  const centreZoom = useCallback(
    (factor: number) => {
      const v = viewportSize();
      flyTo(zoomAt(cameraRef.current, { x: v.width / 2, y: v.height / 2 }, factor));
    },
    [flyTo, viewportSize],
  );

  const fitAll = useCallback(() => {
    const boxes = [
      ...notesRef.current.map((n) => ({ x: n.x, y: n.y, w: noteW(n), h: noteH(n) })),
      ...groupsRef.current.map((g) => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
    ];
    flyTo(fitBounds(boxes, viewportSize(), FIT_PAD));
  }, [flyTo, viewportSize]);

  const resetZoom = useCallback(() => centreZoom(1 / cameraRef.current.z), [centreZoom]);

  useEffect(() => {
    rng.current = mulberry32(Date.now());
    try {
      const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null");
      if (saved && [saved.x, saved.y, saved.z].every(Number.isFinite)) setCamera(saved);
    } catch {}
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      if (flyRaf.current) cancelAnimationFrame(flyRaf.current);
    };
  }, [setCamera]);

  // Remember the view a moment after it stops changing.
  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(VIEW_KEY, JSON.stringify(camera)), 300);
    return () => clearTimeout(t);
  }, [camera]);

  // Wheel pans; Ctrl/Cmd+wheel (and trackpad pinch, which sends ctrlKey) zooms at the cursor.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (e.ctrlKey || e.metaKey) {
        const d = Math.max(-25, Math.min(25, e.deltaY * unit));
        const r = el.getBoundingClientRect();
        jump((c) => zoomAt(c, { x: e.clientX - r.left, y: e.clientY - r.top }, Math.exp(-d * 0.01)));
      } else {
        const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
        jump((c) => panBy(c, -dx * unit, -dy * unit));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [jump]);

  const patch = useCallback(async (id: string, changes: Partial<WallNote>) => {
    const before = notesRef.current.find((n) => n.id === id);
    if (!before) return;
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...changes } : n)));
    const { error } = await browserClient().from("notes").update(changes).eq("id", id);
    if (error) {
      const reverted = Object.fromEntries(Object.keys(changes).map((k) => [k, before[k as keyof WallNote]]));
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...reverted } : n)));
      setError("Could not save that change.");
    } else setError(null);
  }, []);

  const patchGroup = useCallback(async (id: string, changes: Partial<WallGroup>) => {
    const before = groupsRef.current.find((g) => g.id === id);
    if (!before) return;
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...changes } : g)));
    const { error } = await browserClient().from("note_groups").update(changes).eq("id", id);
    if (error) {
      const reverted = Object.fromEntries(Object.keys(changes).map((k) => [k, before[k as keyof WallGroup]]));
      setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...reverted } : g)));
      setError("Could not save that change.");
    } else setError(null);
  }, []);

  const frames = useCallback(() => groupsRef.current.map((g) => ({ id: g.id, x: g.x, y: g.y, w: g.w, h: g.h })), []);

  const add = useCallback(async (at?: Point) => {
    if (raf.current) return; // a tidy is running
    const current = notesRef.current;
    const counts: Record<string, number> = {};
    for (const n of current) counts[n.colour] = (counts[n.colour] ?? 0) + 1;
    const recent = [...current].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((n) => n.colour);
    const colour = nextColour(recent, counts, rng.current);
    const v = viewportSize();
    const mid = screenToCanvas(cameraRef.current, { x: v.width / 2, y: v.height / 2 });
    const pos = at ?? freeSpot(current, { x: Math.round(mid.x - NOTE_SIZE / 2), y: Math.round(mid.y - NOTE_SIZE / 2) }, rng.current);
    const rotation = Math.round((rng.current() * 8 - 4) * 10) / 10;
    const z = Math.max(0, ...current.map((n) => n.z)) + 1;
    const group_id = snapIntoGroup(pos, frames());

    const { data, error } = await browserClient()
      .from("notes")
      .insert({ text: "", colour, x: pos.x, y: pos.y, rotation, z, group_id })
      .select(NOTE_COLUMNS)
      .single();
    if (error || !data) return setError("Could not add a note.");
    setError(null);
    setNotes((prev) => [...prev, data as WallNote]);
    setNewId(data.id);
  }, [frames, viewportSize]);

  const remove = useCallback(async (id: string) => {
    const { error } = await browserClient().from("notes").delete().eq("id", id);
    if (error) return setError("Could not delete that note.");
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const moved = useCallback(
    (id: string, p: Point) => {
      const z = Math.max(0, ...notesRef.current.map((n) => n.z)) + 1;
      void patch(id, { x: p.x, y: p.y, z, group_id: snapIntoGroup(p, frames()) });
    },
    [patch, frames],
  );

  /** After a frame changes size, notes whose centre is now inside (or outside) join (or leave) it. */
  const refreshMembership = useCallback(
    (before: { id: string; x: number; y: number; w: number; h: number }[], after: { id: string; x: number; y: number; w: number; h: number }[]) => {
      for (const n of notesRef.current) {
        const g = snapIntoGroup(n, after);
        if (g === n.group_id) continue;
        // A note placed in a group by Tidy or /cluster-thoughts need not sit inside the frame yet: only change
        // membership for notes that were geometrically in sync with the old frames, or that now sit inside one.
        const inSync = snapIntoGroup(n, before) === n.group_id;
        if (g !== null || inSync) void patch(n.id, { group_id: g });
      }
    },
    [patch],
  );

  const addGroup = useCallback(async () => {
    // First free spot for a frame, scanning the visible area top-left to bottom-right.
    const existing = groupsRef.current;
    const clash = (x: number, y: number) =>
      existing.some((g) => x < g.x + g.w + 16 && x + NEW_GROUP.w + 16 > g.x && y < g.y + g.h + 16 && y + NEW_GROUP.h + 16 > g.y);
    const v = viewportSize();
    const tl = screenToCanvas(cameraRef.current, { x: 0, y: 0 });
    const br = screenToCanvas(cameraRef.current, { x: v.width, y: v.height });
    const start = { x: Math.round(tl.x + 40), y: Math.round(tl.y + 40) };
    let pos = start;
    search: for (let y = start.y; y + NEW_GROUP.h <= Math.max(br.y, start.y + NEW_GROUP.h); y += 40)
      for (let x = start.x; x + NEW_GROUP.w <= Math.max(br.x, start.x + NEW_GROUP.w); x += 40)
        if (!clash(x, y)) {
          pos = { x, y };
          break search;
        }
    const { data, error } = await browserClient().from("note_groups").insert({ name: "", ...pos, ...NEW_GROUP }).select("*").single();
    if (error || !data) return setError("Could not add a group.");
    setError(null);
    setGroups((prev) => [...prev, data as WallGroup]);
    setNewGroupId(data.id);
  }, [viewportSize]);

  const deleteGroup = useCallback(async (id: string) => {
    const { error } = await browserClient().from("note_groups").delete().eq("id", id);
    if (error) return setError("Could not delete that group.");
    setGroups((prev) => prev.filter((g) => g.id !== id));
    setNotes((prev) => prev.map((n) => (n.group_id === id ? { ...n, group_id: null } : n)));
  }, []);

  const frameDragEnd = useCallback(
    (id: string, dx: number, dy: number) => {
      const g = groupsRef.current.find((f) => f.id === id);
      setFrameDrag(null);
      if (!g) return;
      if (dx === 0 && dy === 0) return;
      // The frame's notes move by the same amount.
      void patchGroup(id, { x: Math.round(g.x + dx), y: Math.round(g.y + dy) });
      for (const n of notesRef.current.filter((n) => n.group_id === id)) void patch(n.id, { x: Math.round(n.x + dx), y: Math.round(n.y + dy) });
    },
    [patch, patchGroup],
  );

  const resizeGroup = useCallback(
    async (id: string, w: number, h: number) => {
      const before = frames();
      await patchGroup(id, { w, h });
      refreshMembership(before, frames());
    },
    [patchGroup, refreshMembership, frames],
  );

  const tidy = useCallback(() => {
    if (raf.current) return;
    const plan = planTidy(notesRef.current, groupsRef.current, rng.current);
    if (plan.flights.length === 0) return setError("Drop some notes inside a group first.");
    setError(null);

    const finish = () => {
      for (const g of plan.frames) void patchGroup(g.id, { h: g.h });
      for (const f of plan.flights) void patch(f.id, { x: f.to.x, y: f.to.y, rotation: f.to.rotation });
    };

    if (prefersReducedMotion()) return finish();

    const start = performance.now();
    const total = planDuration(plan);
    setTraceKey((k) => k + 1);
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      if (t >= total) {
        raf.current = undefined;
        setFlights(null);
        setTidyTime(null);
        finish();
        return;
      }
      setFlights(Object.fromEntries(plan.flights.map((f) => [f.id, flightAt(f, t)])));
      setTidyTime(t);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [patch, patchGroup]);

  const onEditing = useCallback((editing: boolean) => {
    editingCount.current = Math.max(0, editingCount.current + (editing ? 1 : -1));
  }, []);

  // Keys: N adds a note; Shift+1 fits all; Shift+0 is 100%; +/- zoom; Space held pans. Not while typing.
  useEffect(() => {
    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
    };
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!spaceHeld.current) {
          spaceHeld.current = true;
          setPanning(true);
        }
        return;
      }
      if (e.repeat) return;
      if (e.shiftKey && e.code === "Digit1") fitAll();
      else if (e.shiftKey && e.code === "Digit0") resetZoom();
      else if (e.key === "+" || e.key === "=") centreZoom(1.25);
      else if (e.key === "-" || e.key === "_") centreZoom(0.8);
      else if (e.key.toLowerCase() === "n" && !e.shiftKey) void add();
      else return;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      spaceHeld.current = false;
      if (gesture.current?.kind !== "pan") setPanning(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [add, fitAll, resetZoom, centreZoom]);

  // ---- Background gestures: pan (middle mouse, Space+drag, one finger), pinch zoom, click to add. ----

  function startPan(e: React.PointerEvent<HTMLDivElement>) {
    gesture.current = { kind: "pan", id: e.pointerId, x: e.clientX, y: e.clientY };
    setPanning(true);
    viewport.current?.setPointerCapture(e.pointerId);
  }

  function onDownCapture(e: React.PointerEvent<HTMLDivElement>) {
    // Clicking out of a note being edited only ends the edit; it does not add a note.
    ignoreNextClick.current = editingCount.current > 0;
    // Middle mouse or Space+drag pans from anywhere, even over a note.
    if (e.pointerType === "mouse" && (e.button === 1 || (e.button === 0 && spaceHeld.current))) {
      e.preventDefault();
      e.stopPropagation();
      startPan(e);
    }
  }

  function onDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || gesture.current?.kind === "pan") return;
    if (e.pointerType === "touch") {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      viewport.current?.setPointerCapture(e.pointerId);
      if (touches.current.size === 1) gesture.current = { kind: "pan", id: e.pointerId, x: e.clientX, y: e.clientY };
      else if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        gesture.current = { kind: "pinch" };
      }
      return;
    }
    if (e.button !== 0) return;
    viewport.current?.setPointerCapture(e.pointerId);
    gesture.current = { kind: "press", id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    if (e.pointerType === "touch" && touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.kind === "pan" && g.id === e.pointerId) {
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      gesture.current = { ...g, x: e.clientX, y: e.clientY };
      jump((c) => panBy(c, dx, dy));
    } else if (g.kind === "pinch" && pinch.current && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const prev = pinch.current;
      pinch.current = { dist, mid };
      jump((c) => zoomAt(panBy(c, mid.x - prev.mid.x, mid.y - prev.mid.y), local(mid.x, mid.y), dist / (prev.dist || dist)));
    } else if (g.kind === "press" && g.id === e.pointerId && !g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) >= CLICK_SLOP) {
      gesture.current = { ...g, moved: true };
    }
  }

  function onUp(e: React.PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (e.pointerType === "touch") {
      touches.current.delete(e.pointerId);
      if (touches.current.size === 0) {
        gesture.current = null;
        pinch.current = null;
        setPanning(false);
      } else if (touches.current.size === 1) {
        // Lifting one finger of a pinch carries on as a pan with the other.
        const [[id, p]] = [...touches.current.entries()];
        gesture.current = { kind: "pan", id, x: p.x, y: p.y };
        pinch.current = null;
      }
      return;
    }
    if (!g) return;
    gesture.current = null;
    if (g.kind === "pan") {
      setPanning(spaceHeld.current);
      return;
    }
    if (g.kind === "press" && !g.moved && !ignoreNextClick.current) {
      const p = screenToCanvas(cameraRef.current, local(e.clientX, e.clientY));
      void add({ x: Math.round(p.x - NOTE_SIZE / 2), y: Math.round(p.y - NOTE_SIZE / 2) });
    }
  }

  function onCancel(e: React.PointerEvent<HTMLDivElement>) {
    touches.current.delete(e.pointerId);
    gesture.current = null;
    pinch.current = null;
    setPanning(spaceHeld.current);
  }

  const hasGrouped = notes.some((n) => n.group_id !== null);

  function offsetFor(n: WallNote): FlightState | undefined {
    const f = flights?.[n.id];
    if (f) return f;
    if (frameDrag && n.group_id === frameDrag.id) return { x: n.x + frameDrag.dx, y: n.y + frameDrag.dy, rotation: n.rotation, scale: 1 };
    return undefined;
  }

  const zoom = camera.z;

  return (
    <>
      <div className="wall-head">
        <div>
          <PageHeader title="Thoughts" lede="A wall of sticky notes for loose ideas. Click empty space or press N to add one." />
        </div>
        <div className="row wall-actions">
          <button type="button" className="btn secondary bar-btn" onClick={() => void addGroup()} disabled={busy}>
            <Frame size={14} strokeWidth={1.5} /> New group
          </button>
          <button type="button" className="btn secondary bar-btn" onClick={tidy} disabled={busy || !hasGrouped}>
            <LayoutGrid size={14} strokeWidth={1.5} /> Tidy
          </button>
          <button type="button" className="btn bar-btn wall-add" onClick={() => void add()} disabled={busy}>
            <Plus size={14} strokeWidth={1.5} /> New note <kbd className="mono kbd">N</kbd>
          </button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div
        ref={viewport}
        className="wall"
        data-busy={busy}
        data-panning={panning}
        aria-label="Thoughts wall"
        style={{ "--cam-x": `${camera.x}px`, "--cam-y": `${camera.y}px`, "--cam-z": zoom } as React.CSSProperties}
        onPointerDownCapture={onDownCapture}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
      >
        <div className="wall-layer" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${zoom})` }}>
          {groups.map((g) => (
            <WallFrame
              key={g.id}
              group={g}
              zoom={zoom}
              offset={frameDrag?.id === g.id ? { x: frameDrag.dx, y: frameDrag.dy } : null}
              autoFocus={g.id === newGroupId}
              traceKey={busy ? traceKey : undefined}
              typedChars={tidyTime === null ? undefined : Math.max(0, Math.floor((tidyTime - TRACE_S) * TYPE_CPS))}
              onDragStart={(id) => setFrameDrag({ id, dx: 0, dy: 0 })}
              onDrag={(id, dx, dy) => setFrameDrag({ id, dx, dy })}
              onDragEnd={frameDragEnd}
              onResize={(id, w, h) => void resizeGroup(id, w, h)}
              onRename={(id, name) => void patchGroup(id, { name })}
              onDelete={(id) => void deleteGroup(id)}
            />
          ))}
          {notes.map((n) => (
            <WallNoteView key={n.id} note={n} zoom={zoom} isNew={n.id === newId} flight={offsetFor(n)} onPatch={patch} onDelete={remove} onMoved={moved} onEditing={onEditing} />
          ))}
        </div>
        {notes.length === 0 && groups.length === 0 && <p className="wall-hint">Click anywhere to add a note.</p>}
        <div className="wall-zoom" role="group" aria-label="Zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="icon-btn" aria-label="Zoom out" title="Zoom out (-)" onClick={() => centreZoom(0.8)}>
            <Minus size={14} strokeWidth={1.5} />
          </button>
          <button type="button" className="wall-zoom-pct mono" title="Reset to 100% (Shift+0)" onClick={resetZoom}>
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className="icon-btn" aria-label="Zoom in" title="Zoom in (+)" onClick={() => centreZoom(1.25)}>
            <Plus size={14} strokeWidth={1.5} />
          </button>
          <button type="button" className="icon-btn" aria-label="Zoom to fit" title="Fit all (Shift+1)" onClick={fitAll}>
            <Maximize size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </>
  );
}
