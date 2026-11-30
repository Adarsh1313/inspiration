# Spec: Thoughts v2

Status: ready-for-agent
Builds on docs/specs/thoughts-wall.md (wall, notes, groups, Tidy, `/cluster-thoughts` all stay). Source: docs/research/hub-v2-grill.md, "Settled" → Thoughts.

## Problem Statement

The wall is a fixed 1600 x 1000 board that scrolls. Notes are one fixed size, groups resize only from one corner, and the colour / pin / delete icons float detached above the note. There is no way to select several notes at once, and no way to hand a cluster of thoughts to Claude as work.

## Solution

/thoughts becomes an infinite canvas with zoom and pan, like tldraw and FigJam, keeping the existing look and motion.

- **Canvas:** no edges. Wheel / two-finger trackpad pans. Ctrl+wheel or pinch zooms around the cursor, 25% to 400%. Space+drag and middle-mouse drag pan. `Shift+1` zooms to fit all notes, `Shift+0` resets to 100%, `+` / `-` step zoom. A small zoom control (−, percentage, +, fit) sits bottom right of the wall. The last view (x, y, zoom) is saved in localStorage. The dot grid moves and scales with the canvas.
- **Notes resize:** a selected note shows handles on all four corners and edges. Width and height change independently, from 0.75x to 3x the base note size. Text keeps its size and wraps. Saved as `w`, `h`.
- **Groups resize from every edge:** frames get the same eight handles (four corners, four edges), replacing the single bottom-right grip. A frame cannot shrink smaller than the box around its notes.
- **Icons inside the note:** colour, pin and delete move into a row inside the note's bottom band, shown on hover, focus or selection (always when selected on touch). Nothing floats outside the note.
- **Multi-select:** click selects one; Shift+click adds or removes; dragging on empty canvas draws a marquee that selects every note it touches. Clicking a frame's label selects the group. A plain click on empty canvas still drops a new note (a drag never does). `Esc` clears the selection. Selected notes move together and `Delete` removes them (one confirm with the count).
- **Send to Claude:** when the selection is 1–3 notes or one group, a small floating bar under the selection shows `Send to Claude`. It opens a sheet: pick a project card from /projects (or "No project"), an optional one-line ask, and a preview of the note text. Send writes a pending `claude_requests` row. Nothing runs; the projects-agent spec later turns approved rows into issues and PRs. Sent notes show a small "Sent" mark in their icon row.

## User Stories

1. As Adarsh, I want the wall to have no edges, so that I never run out of room.
2. As Adarsh, I want to pan with the wheel, trackpad, Space+drag or middle mouse, so that moving around feels like tldraw and FigJam.
3. As Adarsh, I want Ctrl+wheel and pinch to zoom around my cursor between 25% and 400%, so that I can see the whole wall or one note up close.
4. As Adarsh, I want `Shift+1` to fit all notes and `Shift+0` to return to 100%, plus a small zoom control, so that I can recover my place.
5. As Adarsh, I want the wall to reopen at the view I left, so that it feels like the same physical wall.
6. As Adarsh, I want to resize a note from any corner or edge with independent width and height, so that long thoughts get room.
7. As Adarsh, I want a group frame to resize from any edge or corner, so that I am not stuck with the bottom-right grip.
8. As Adarsh, I want a frame never to shrink past its notes, so that resizing does not orphan notes.
9. As Adarsh, I want the colour, pin and delete icons inside the note, so that they don't float away from it.
10. As Adarsh, I want Shift+click and marquee selection, so that I can pick several notes at once.
11. As Adarsh, I want to click a frame's label to select the whole group, so that a group is one selection.
12. As Adarsh, I want to move or delete a selection together, so that tidying by hand is fast.
13. As Adarsh, I want a plain click on empty canvas to still drop a note while a drag draws a marquee, so that adding stays one click.
14. As Adarsh, I want `Send to Claude` on 1–3 notes or a group, with a project pick and an optional ask, so that a cluster of thoughts becomes queued work.
15. As Adarsh, I want nothing to run until I approve it later in Projects, so that Claude never acts on a stray note.
16. As Adarsh, I want sent notes marked, so that I know what I've already handed off.
17. As Adarsh, I want touch to work: one finger pans, pinch zooms, tap selects, the `+ New note` button adds, so that the phone stays usable.
18. As Adarsh, I want reduced motion to skip zoom easing and flights, so that the page respects my setting.

## Implementation Decisions

- **Schema** (new migration):
  - `notes`: add `w`, `h` (numbers, canvas units, nullable → base size), `sent_at` (timestamptz, nullable). Existing x, y stay valid as canvas coordinates (origin unchanged).
  - `claude_requests`: `id`, `source` (text, `'thoughts'`), `project_id` (nullable FK → `projects`), `ask` (text, nullable), `payload` (jsonb: note ids, group id, note text snapshot), `status` (`pending` | `approved` | `rejected` | `done`, default `pending`), `created_at`. RLS owner-only. `hub_worker` gets select and update (status) only. This is the shared queue the projects-agent spec reads; keep it generic (no Thoughts-only columns).
  - Log a `Thoughts` action event on send if the action-events table exists by then; otherwise skip (the today spec adds it).
- **Modules (pure, tested):**
  - **Camera** (`lib/wall/camera.ts`): `screenToCanvas`, `canvasToScreen`, `zoomAt(camera, point, factor)` (clamped 0.25–4, the point under the cursor stays fixed), `panBy`, `fitBounds(boxes, viewport, padding)`.
  - **Resize** (`lib/wall/resize.ts`): `resizeBox(box, handle, delta, {min, max, contain?})` for the eight handles; `contain` is the notes' bounding box for frames. Opposite edge stays fixed.
  - **Selection** (`lib/wall/selection.ts`): `marqueeHits(rect, boxes)`, `toggle(sel, id)`, `canSend(sel)` (1–3 notes, or exactly one group).
  - **Placement:** drop `clampToWall` and the `WALL` constant; `freeSpot` searches near the viewport centre instead of inside the wall. `snapIntoGroup` uses each note's real `w`, `h`.
  - **Tidy planner:** uses note sizes; row pitch = largest note in the group + gap. Rest unchanged.
- **Rendering:** one transformed layer (`transform: translate() scale()`) holds notes and frames; the dot grid is a CSS background whose size and position follow the camera. Pointer math goes through Camera. No canvas library. Text editing stays a DOM textarea inside the note.
- **Gestures:** pointer events only. Wheel without Ctrl = pan; with Ctrl (also what trackpad pinch sends) = zoom. Touch: one-pointer drag on empty canvas pans, two-pointer pinch zooms, tap selects. Click-to-add fires only if the pointer moved less than 4 screen px.
- **Floating bar and sheet:** the bar sits under the selection's bounds in screen space and hides while dragging or zooming. The sheet reuses the existing sheet/dialog pattern; the project list comes from `projects`.
- **Tokens and DESIGN.md:** handles, selection outline, marquee fill, zoom control and floating bar use tokens only; add any new ones to `design/tokens.css`. Update the DESIGN.md "Thoughts wall" section: infinite canvas (drop "1600 x 1000"), in-note icon row, eight-handle frames, selection, Send bar.
- **Motion:** zoom-to-fit and `Shift+0` ease over a short token duration; wheel and pinch zoom follow the input with no easing. Selection, handles and the icon row only fade. Reduced motion: instant camera moves, no fades. Load my-motion for any new motion.

## Testing Decisions

- Vitest on the pure modules through public functions: `zoomAt` keeps the cursor point fixed and clamps; `screenToCanvas`/`canvasToScreen` round-trip; `fitBounds` contains every box; `resizeBox` for each of the eight handles keeps the opposite edge fixed and respects min, max and `contain`; `marqueeHits` picks touching notes; `canSend` rules; `freeSpot` near a viewport never overlaps; Tidy still deterministic with mixed note sizes.
- By hand in the built-in browser: desktop and phone width, light and dark, reduced motion on and off, trackpad and mouse wheel. Check that click-to-add and marquee don't fight, and that a sent request appears as a pending row.
- No end-to-end test.

## Out of Scope

- Running anything from a request (projects-agent spec), approving requests in /projects, creating GitHub issues.
- Multiplayer, comments, connectors/arrows, minimap, undo history, rotating notes by hand.
- Copy/paste and duplicate of notes.

## Further Notes

Research (tldraw, FigJam), what was kept:
- Both: wheel/trackpad pans, Ctrl+wheel/pinch zooms toward the cursor, Space+drag pans, `Shift+1` fit and `Shift+0` 100%, zoom % control in a corner. Kept as is.
- Note resize: tldraw sticky notes are fixed-size and grow with text; FigJam stickies resize freely. Chose FigJam's free resize.
- Frames/sections: both resize from all eight handles on the selection bounds. Kept; added the "can't shrink past notes" rule.
- Toolbars: both float a contextual toolbar above the selection. Adarsh wants per-note icons inside the note instead; only the multi-select Send bar floats.
- Multi-select: both use Shift+click and marquee on empty canvas; FigJam selects a section by its label. Kept both. Click-on-empty-to-add is ours; the 4 px move threshold separates it from marquee.
- Bump the top-bar version tag when this ships.

## Progress

- [ ] **A. Infinite canvas**: Camera module + tests, transformed layer, pan/zoom gestures (wheel, Ctrl+wheel, pinch, Space/middle drag, touch), zoom control, `Shift+1`/`Shift+0`, saved view, dot grid follows camera, placement off the fixed wall. Done when existing notes and frames work unchanged at any zoom.
- [ ] **B. Note resize + in-note icons**: migration (`w`, `h`), Resize module + tests, eight handles on a selected note, icon row inside the note, Tidy and snap using real sizes.
- [ ] **C. Frame edge resize**: eight handles on frames with the contain rule, replacing the corner grip.
- [ ] **D. Multi-select**: Selection module + tests, Shift+click, marquee, group select by label, move and delete together, `Esc`.
- [ ] **E. Send to Claude**: `claude_requests` migration, floating bar, project sheet, pending row on send, `sent_at` mark; DESIGN.md section updated; version bump.
