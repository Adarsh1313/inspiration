"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Frame, LayoutGrid, Maximize, Minus, Plus, Send } from "lucide-react";
import { InfoFlow } from "@/components/info-flow";
import { PageHeader } from "@/components/page-header";
import { browserClient } from "@/lib/supabase-browser";
import { nextColour } from "@/lib/wall/colour";
import { easeInOutCubic, prefersReducedMotion } from "@/lib/wall/motion";
import { HOME, bounds, fitBounds, lerpCamera, panBy, screenToCanvas, zoomAt, type Camera, type Rect } from "@/lib/wall/camera";
import { EMPTY, MAX_SEND_NOTES, canSend, isEmpty, marqueeHits, rectFrom, sendPayload, toggle, type Selection, type SendPayload } from "@/lib/wall/selection";
import { NOTE_COLUMNS, type WallGroup, type WallNote } from "@/lib/wall/model";
import { NOTE_SIZE, freeSpot, noteH, noteW, snapIntoGroup, type Point } from "@/lib/wall/placement";
import { mulberry32 } from "@/lib/wall/rng";
import { flightAt, planDuration, planTidy, type FlightState } from "@/lib/wall/tidy";
import { WallFrame } from "./wall-frame";
import { WallNoteView } from "./wall-note";
import { SendSheet, type ProjectOption } from "./send-sheet";
import { logAction } from "@/lib/actions-log";
import { projectForGroup, type Light } from "@/lib/wall/lights";

const NEW_GROUP = { w: 596, h: 368 };
const TRACE_S = 0.5; // frame outline trace
const TYPE_CPS = 45; // label characters per second
const VIEW_KEY = "thoughts-camera";
const CLICK_SLOP = 4; // screen px a press may move and still count as a click
const FLY_MS = 240;
const FIT_PAD = 48;

type Gesture =
  | { kind: "pan"; id: number; x: number; y: number }
  | { kind: "press"; id: number; x: number; y: number; moved: boolean; shift: boolean; from: Point }
  | { kind: "pinch" };

export function Wall({ initialNotes, initialGroups, projects, lights = {} }: { initialNotes: WallNote[]; initialGroups: WallGroup[]; projects: ProjectOption[]; lights?: Record<string, Light> }) {
  const [notes, setNotes] = useState<WallNote[]>(initialNotes);
  const [groups, setGroups] = useState<WallGroup[]>(initialGroups);
  const [newId, setNewId] = useState<string | null>(null);
  const [newGroupId, setNewGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frameDrag, setFrameDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [selection, setSelection] = useState<Selection>(EMPTY);
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const [noteDrag, setNoteDrag] = useState<Point | null>(null);
  const [marquee, setMarquee] = useState<Rect | null>(null); // canvas units
  const [sending, setSending] = useState<SendPayload | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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

  const removeMany = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const { error } = await browserClient().from("notes").delete().in("id", ids);
    if (error) return setError(ids.length > 1 ? "Could not delete those notes." : "Could not delete that note.");
    setNotes((prev) => prev.filter((n) => !ids.includes(n.id)));
    setSelection((s) => ({ ...s, notes: s.notes.filter((n) => !ids.includes(n)) }));
  }, []);

  const remove = useCallback((id: string) => void removeMany([id]), [removeMany]);

  const selectNote = useCallback((id: string, additive: boolean) => setSelection((s) => toggle(s, id, additive)), []);

  /** A note drag moves every selected note (or just the dragged one if it is not selected). */
  const noteDragEnd = useCallback(
    (id: string, d: Point) => {
      setNoteDrag(null);
      if (d.x === 0 && d.y === 0) return;
      const sel = selectionRef.current.notes;
      const ids = sel.includes(id) ? sel : [id];
      const base = Math.max(0, ...notesRef.current.map((n) => n.z)) + 1;
      notesRef.current
        .filter((n) => ids.includes(n.id))
        .forEach((n, i) => {
          const p = { x: Math.round(n.x + d.x), y: Math.round(n.y + d.y) };
          void patch(n.id, { ...p, z: base + i, group_id: snapIntoGroup({ ...p, w: n.w, h: n.h }, frames()) });
        });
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
    setSelection((s) => (s.group === id ? EMPTY : s));
  }, []);

  /** Delete key: the selected notes, or the selected group (its notes stay). One confirm with the count. */
  const deleteSelection = useCallback(() => {
    const sel = selectionRef.current;
    if (sel.group) {
      if (window.confirm("Delete this group? Its notes stay on the wall.")) void deleteGroup(sel.group);
    } else if (sel.notes.length > 0) {
      const n = sel.notes.length;
      if (window.confirm(n === 1 ? "Delete this note?" : "Delete " + n + " notes?")) void removeMany(sel.notes);
    }
  }, [deleteGroup, removeMany]);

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
    async (id: string, box: Rect) => {
      const before = frames();
      await patchGroup(id, box);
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
      if (e.key === "Escape") setSelection(EMPTY);
      else if (e.key === "Delete" || e.key === "Backspace") deleteSelection();
      else if (e.shiftKey && e.code === "Digit1") fitAll();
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
  }, [add, fitAll, resetZoom, centreZoom, deleteSelection]);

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
    const from = screenToCanvas(cameraRef.current, local(e.clientX, e.clientY));
    gesture.current = { kind: "press", id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, shift: e.shiftKey, from };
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
    } else if (g.kind === "press" && g.id === e.pointerId) {
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < CLICK_SLOP) return;
      if (!g.moved) gesture.current = { ...g, moved: true };
      // A drag on empty canvas draws a marquee.
      setMarquee(rectFrom(g.from, screenToCanvas(cameraRef.current, local(e.clientX, e.clientY))));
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
    if (g.kind !== "press") return;
    if (g.moved) {
      const m = rectFrom(g.from, screenToCanvas(cameraRef.current, local(e.clientX, e.clientY)));
      setMarquee(null);
      const hits = marqueeHits(m, notesRef.current.map((n) => ({ id: n.id, x: n.x, y: n.y, w: noteW(n), h: noteH(n) })));
      setSelection((s) => (g.shift ? { notes: [...new Set([...s.notes, ...hits])], group: null } : { notes: hits, group: null }));
      return;
    }
    if (ignoreNextClick.current) return;
    // A click on empty canvas first clears a selection; with nothing selected it drops a note.
    if (!isEmpty(selectionRef.current)) return setSelection(EMPTY);
    const p = screenToCanvas(cameraRef.current, local(e.clientX, e.clientY));
    void add({ x: Math.round(p.x - NOTE_SIZE / 2), y: Math.round(p.y - NOTE_SIZE / 2) });
  }

  function onCancel(e: React.PointerEvent<HTMLDivElement>) {
    setMarquee(null);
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

  const openSend = () => setSending(sendPayload(selection, notes, groups));

  /** Queue a pending request and mark its notes sent. Nothing runs. */
  async function send(projectId: string | null, ask: string): Promise<boolean> {
    if (!sending) return false;
    const { error } = await browserClient()
      .from("claude_requests")
      .insert({ source: "thoughts", project_id: projectId, ask: ask || null, payload: sending });
    if (error) {
      setError("Could not send that to Claude.");
      return false;
    }
    setError(null);
    const at = new Date().toISOString();
    const ids = sending.note_ids;
    setNotes((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, sent_at: at } : n)));
    // A group remembers the project it was sent to, so the next send is one click.
    const gid = sending.group_id;
    if (gid && projectId && groups.find((g) => g.id === gid)?.project_id !== projectId) {
      setGroups((prev) => prev.map((g) => (g.id === gid ? { ...g, project_id: projectId } : g)));
      await browserClient().from("note_groups").update({ project_id: projectId }).eq("id", gid);
    }
    await browserClient().from("notes").update({ sent_at: at }).in("id", ids);
    setSelection(EMPTY);
    await logAction(browserClient(), { category: "thoughts", kind: "send", title: `Sent ${ids.length} ${ids.length === 1 ? "note" : "notes"} to Claude`, status: "pending", url: "/projects" });
    setNotice("Queued for Claude. Approve it in Projects.");
    return true;
  }

  /** The floating Send bar sits under the selection, in screen space, while nothing is moving. */
  function sendBar() {
    if (isEmpty(selection) || noteDrag || frameDrag || marquee || panning || busy) return null;
    const g = selection.group ? groups.find((f) => f.id === selection.group) : null;
    const picked = notes.filter((n) => selection.notes.includes(n.id));
    const boxes = g ? [g] : picked.map((n) => ({ x: n.x, y: n.y, w: noteW(n), h: noteH(n) }));
    if (boxes.length === 0) return null;
    const b = bounds(boxes);
    const v = viewportSize();
    const left = Math.min(Math.max((b.x + b.w / 2) * zoom + camera.x, 0), v.width);
    const top = Math.min((b.y + b.h) * zoom + camera.y, v.height - 48);
    const ok = canSend(selection);
    const label = g ? g.name || "Group" : picked.length === 1 ? "1 note" : `${picked.length} notes`;
    return (
      <div className="send-bar" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
        <span className="send-bar-label">{label}</span>
        {ok ? (
          <button type="button" className="btn bar-btn" onClick={openSend}>
            <Send size={14} strokeWidth={1.5} /> Send to Claude
          </button>
        ) : (
          <span className="send-bar-hint">Send takes up to {MAX_SEND_NOTES} notes</span>
        )}
      </div>
    );
  }

  /** The box a frame cannot shrink past: its notes that sit inside it. */
  function containFor(g: WallGroup): Rect | null {
    const inside = notes.filter((n) => n.group_id === g.id && snapIntoGroup(n, [g]) === g.id);
    return inside.length ? bounds(inside.map((n) => ({ x: n.x, y: n.y, w: noteW(n), h: noteH(n) }))) : null;
  }

  return (
    <>
      <div className="wall-head">
        <div>
          <PageHeader title="Thoughts" lede="A wall of sticky notes for loose ideas. Click empty space or press N to add one." info={<InfoFlow page="thoughts" label="Thoughts" />} />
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
      {notice && !error && (
        <p className="notice" role="status" onAnimationEnd={() => setNotice(null)}>
          {notice}
        </p>
      )}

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
              selected={selection.group === g.id}
              contain={containFor(g)}
              onSelect={(id) => setSelection({ notes: [], group: id })}
              offset={frameDrag?.id === g.id ? { x: frameDrag.dx, y: frameDrag.dy } : null}
              autoFocus={g.id === newGroupId}
              traceKey={busy ? traceKey : undefined}
              typedChars={tidyTime === null ? undefined : Math.max(0, Math.floor((tidyTime - TRACE_S) * TYPE_CPS))}
              onDragStart={(id) => setFrameDrag({ id, dx: 0, dy: 0 })}
              onDrag={(id, dx, dy) => setFrameDrag({ id, dx, dy })}
              onDragEnd={frameDragEnd}
              onResize={(id, box) => void resizeGroup(id, box)}
              onRename={(id, name) => void patchGroup(id, { name })}
              onDelete={(id) => void deleteGroup(id)}
            />
          ))}
          {notes.map((n) => (
            <WallNoteView
              key={n.id}
              note={n}
              light={lights[n.id] ?? null}
              zoom={zoom}
              isNew={n.id === newId}
              selected={selection.notes.includes(n.id)}
              showHandles={selection.notes.length === 1 && selection.notes[0] === n.id && !busy}
              flight={offsetFor(n)}
              dragOffset={noteDrag && selection.notes.includes(n.id) ? noteDrag : null}
              onPatch={patch}
              onDelete={remove}
              onSelect={selectNote}
              onDragMove={(_, d) => setNoteDrag(d)}
              onDragEnd={noteDragEnd}
              onEditing={onEditing}
            />
          ))}
        </div>
        {marquee && (
          <div
            className="wall-marquee"
            aria-hidden="true"
            style={{ left: marquee.x * zoom + camera.x, top: marquee.y * zoom + camera.y, width: marquee.w * zoom, height: marquee.h * zoom }}
          />
        )}
        {sendBar()}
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
      <SendSheet payload={sending} projects={projects} defaultProject={projectForGroup(groups.find((g) => g.id === sending?.group_id) ?? null, projects)} onClose={() => setSending(null)} onSend={send} />
    </>
  );
}
