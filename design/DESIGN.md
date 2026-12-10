# Personal hub — design system

The shell layout is modelled on [Hairline /figures](https://hairline.lucasmarkes.com/figures) (MIT) and is not redesigned. Redesign decisions: `design/page-redesign.md`; build: `docs/specs/hub-redesign-v6.md`. Values live in `tokens.css`; components use tokens only.

## Feel
A writing desk at night: charcoal paper, ink, a desk lamp. Warm, exact, unhurried. The chrome is quiet; richness lives in two moments, the Design wall (real posters, full colour) and Today's Needs you list (large serif).

**Signature:** a thin amber ink rule (`--rule-w`, `--accent`) marks the one current thing on a page: the active nav row, the selected tab, the focused Needs you row, the open card. Nowhere else.

## Shell (every page)
- **Top bar** (`--topbar-h`, sticky, translucent `--topbar-bg` + backdrop blur): site name plus a Mono version tag (from package.json); shortcuts, theme toggle, LinkedIn, GitHub on the right.
- **Side nav** (`--sidenav-w`): rows `--row-h` tall with icon, label, Mono count. The active row sits on a `--pill` fill with the amber rule; one indicator slides between rows.
- **Mobile (<48rem)**: the side nav becomes a top sheet.

## Layout
- **One page header** (`PageHeader`): optional breadcrumb; title row (serif title left, at most one primary action and two icon buttons right); one-line lede; optional toolbar (tabs, chips, search, secondary actions).
- **Four templates, nothing else**: `layout-feed` (full-width wall), `layout-side` (main + fixed `--side-w` pane, stacks under 64rem), `layout-canvas` (fills the viewport), `layout-prose` (`--prose-max` column). No page invents a column ratio.
- **Rhythm**: header→toolbar `--space-4`, toolbar→content `--space-6`, between sections `--space-8`, inside a card `--space-5`, between rows `--space-2`, section heading→content `--space-3`.
- **Breakpoints**: 48rem (phone) and 64rem (side pane stacks). No others.
- Actions live in the header, never at the page bottom.

## Type
| Role | Face | Size | Weight |
| --- | --- | --- | --- |
| Page title (h1) | Geist Serif | `--text-title` | regular |
| Needs you rows, key figures | Geist Serif | `--text-lg` | regular |
| Section heading, card title | Geist Sans | `--text-md` | medium |
| Body, UI | Geist Sans | `--text-base` / `--text-sm` | regular |
| Counts, ages, code | Geist Mono, tabular | `--text-xs` | regular |

No italic accents, no ALL CAPS.

## Colour
Warm-cast near-neutrals (chroma ≤ .01), dark first, paper light second (`data-theme="light"`, chosen with the toggle). Ink in three steps, all ≥ 4.5:1 on every fill including `--pill`.
**One accent, lamp amber** (`--accent`): the signature rule, focus, the primary button, the one key figure. The light theme uses a darker amber so it passes 4.5:1 as text. `--danger` only for failure and destructive confirm.

## Components (one of each)
- **PageHeader**, **Breadcrumb**, **Tabs** (sliding underline), **Chips** (filters), **SectionHeading**.
- **Buttons**: primary amber fill, secondary hairline; `--radius-md`; no built-in margin. Secondary actions are 16px icon buttons with a tooltip.
- **Rows** (lists): one row style, `--space-2` apart. **Cards**: `--radius-lg`.
- Every list has empty, loading (skeleton shaped like the page) and error states in plain words.
- Undo instead of confirm dialogs for anything reversible. Keyboard: `j`/`k`, Enter, Esc, `/`.

## Motion (my-motion + Emil)
Each one confirms an action or shows where something went. All off under reduced motion.
1. Sliding selection in the side nav and tabs (`--dur-base`).
2. Press dip `scale(var(--press))` on every button.
3. Confirm swap: Done, Send, Save, Sync, Check now become a tick and a word for `--dur-confirm`.
4. Done collapses: strike, fade, height closes; an Undo bar stays 6 s.
5. Grow from source: the card overlay grows out of the clicked card; contents fade in `--delay-content` later; arrows cross-fade.
6. Content swap: a tab or filter change fades .4→1 over `--dur-swap`.
7. Counts tween when they change.
8. Following tooltip between icon buttons in a row.
9. Skeletons match the real layout.
10. Focus: 1.5px amber ring at 2px offset; inputs add a soft glow.

Banned: hover lift or scale on cards, `transition-all`, loops on anything not live, staggered page entrances. Thoughts keeps its richer motion (below).

## Icons
Lucide at 1.5 stroke, 16px, `--ink-muted`. Brand glyphs simple, not coloured.

## Pages
- **Today** (side): Needs you leads in serif with its action on the row; side pane Calendar, Overnight runs, health lines (red only on failure). The morning email follows the same order.
- **Design** (feed): edge-to-edge masonry, titles on hover or focus, chips and search in the toolbar, overlay viewer; tip carousel under the wall.
- **Jobs** (side): one header and tab row on every subpage; one row style; funnel bar and Fetch now in the pane. Teardown is prose.
- **Cold email** (side): Their turn / Your turn / Nudge due; check and import in the pane.
- **Projects** (side): one row per project; Claude queue and Controls in the pane.
- **Loops** (side): grouped rows; Add loop primary, Sync icon.
- **Watch notes** (feed), **Thoughts** (canvas), **Notepad** (prose, serif writing column).
- **Calendar chips** use the `--cat-*` fills.

## Thoughts wall (/thoughts)
A physical wall of sticky notes, the one place with richer motion. Specs: docs/specs/thoughts-wall.md, docs/specs/thoughts-v2.md.
- **Wall**: an infinite canvas. `--surface-sunken` with a dot grid (`--line-strong`, `--wall-grid` pitch that scales with zoom) inside a hairline-bordered, `--radius-lg` viewport that fills the screen under the header. Wheel pans, Ctrl+wheel or pinch zooms (25–400%), Space or middle-mouse drag pans; a zoom control sits bottom right.
- **Note**: `--note-size` square by default, resizable 0.75–3x from eight handles. Five colours, Kalam (`--font-hand`) text, a darker adhesive strip, `--shadow-note`. New notes get a colour that is not either of the last two and favours the least used.
- **Note icons**: one row inside the note's bottom band, shown on hover, focus or selection.
- **Frame (group)**: dashed `--line-strong` border on `--surface`, name in Geist Sans medium, hover-only delete, resize from all eight handles; it cannot shrink past its notes.
- **Selection**: `--accent` outline (`--select-stroke`, `--select-gap`); corner handles keep their screen size at any zoom. The marquee is an 8% `--accent` fill with a hairline border.
- **Send bar**: a small floating bar under a selection of 1–3 notes or one group, holding "Send to Claude", opening a sheet (project, optional ask, preview).
- **Motion** (allowed here only): drop-in, drag lift, Tidy flight (0.85 s curve, 32 ms stagger), frame outline trace, label type-on, a 240 ms camera glide, fades on the icon row and Send bar. All skipped under reduced motion.

## Hub extension (extension/)
The Chrome extension writes to Watch notes and uses this system's tokens (imported from design/tokens.css at build).
- **Side panel**: one column on `--bg`, `--space-4` padding. Page title in Geist Sans medium, URL in Mono `--ink-faint`, a primary "Save to Watch notes" button, then the notes editor. A one-line status in `--text-xs`.
- **YouTube note box**: a `--surface` card with `--shadow-lift` and `--radius-lg`, centred above the player controls, inside the player so it shows in fullscreen. YouTube's root font is 10px, so rem tokens are scaled by 1.6 there.
- **Motion**: the box and buttons only fade (`--dur-fast`); none under reduced motion.

## Contrast floor
`--ink-faint` clears 4.5:1 on every fill it sits on, the active `--pill` included, in both themes.
