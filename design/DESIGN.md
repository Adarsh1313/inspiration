# Personal hub — design system

Decided up front (not re-opened): the layout and brand are modelled on [Hairline /figures](https://hairline.lucasmarkes.com/figures) (MIT). Geist Serif for headings, Geist Sans for body, Geist Mono for counts, and light motion. Values live in `tokens.css`; components use tokens only.

## Feel
A quiet, near-monochrome reading room. The references are the colour, and the chrome stays out of the way: hairline borders, soft card shadows, lots of air, small type.

## Shell (every page)
- **Top bar** (`--topbar-h`, sticky, translucent `--topbar-bg` + backdrop blur): site name in Geist Sans medium plus a Geist Mono version tag on the left; theme toggle, LinkedIn and GitHub icons (`--ink-muted`, ink on hover) on the right.
- **Side nav** (`--sidenav-w`): Design, Jobs › Cold email, Thoughts, Notepad. Each row has an icon, a label and a Mono count right-aligned in `--ink-faint`. The active row sits on a `--pill` fill with `--radius-md`. On /design the Design row expands to list shelves with counts.
- **Content column** (`--content-max`, gutter `--gutter`, top padding `--space-8`): heading, a one-paragraph lede in `--ink-muted` (max `--prose-max`), then shelves.
- **Shelf**: a heading (Sans medium, `--text-md`) plus a Mono "n of n" in `--ink-faint`, then a grid (`auto-fill, minmax(--card-min, 1fr)`, gap `--space-4`). Shelves are separated by `--space-8`.
- **Mobile (<768px)**: the side nav becomes a top sheet opened from the top bar, in the same order. Shelves become a scrolling chip row, as on Hairline.

## Type
| Role | Face | Size | Weight |
| --- | --- | --- | --- |
| Page heading | Geist Serif | `--text-lg` | regular |
| Card page title | Geist Serif | `--text-xl` | regular |
| Shelf heading, card title | Geist Sans | `--text-md` / `--text-base` | medium |
| Body, lede, UI | Geist Sans | `--text-base` / `--text-sm` | regular |
| Counts, version tag, slugs, code | Geist Mono | `--text-xs` | regular |

There are no italic accent words in headings, and nothing is ALL CAPS except source chips if needed.

## Colour
- Near-white `--bg` / near-black dark `--bg`, ink in three steps (`--ink`, `--ink-muted`, `--ink-faint`), and hairline `--line`.
- **One accent** (`--accent`, a restrained blue), used only for focus rings, the primary button and the active input. Nav and selection use the neutral `--pill`, not the accent.
- `--danger` is used only for the delete confirm and inline errors.
- The theme follows the system on the first visit, then `data-theme` on `<html>` remembers the choice.

## Components
- **Card**: `--surface`, `--radius-lg`, `--shadow-card`, and a 4:3 poster on `--surface-sunken`. Below the poster sit the title and a source icon. Its states:
  - Hover: `--shadow-lift`, the clip plays, and the summary fades in over the bottom of the poster.
  - Menu: a three-dot button, top right, visible on hover or focus.
- **Paste bar**: label, wide input, primary button. It has a hairline border, and the accent shows only on focus and on the button. The preview card renders below it with Save, Edit and Discard.
- **Chips** (source filters, tags): `--radius-sm`, hairline border, `--text-xs`. The active chip has a `--pill` fill.
- **Buttons**: primary is accent fill with `--accent-ink`. Secondary is hairline border, transparent. Both use `--radius-md`.
- **Inline errors** sit under the input in `--danger`, `--text-sm`. There are no toasts for errors.

## Motion (light)
Owned by my-motion + Emil's rules; this is the budget, not the implementation.
- Allowed: hover colour/shadow (`--dur-fast`), summary fade and filter reflow (`--dur-base`, `--ease-out`), mobile nav sheet (`--dur-slow`, `--ease-drawer`), and the theme swap (no transition on colours, to avoid flashing).
- Not allowed: page transitions, staggered entrances, scroll-triggered reveals, parallax, or decorative loops.
- Reduced motion: durations drop to 0, clips don't autoplay, and the still poster shows.

## Icons
One stroke icon set at 1.5 stroke and 16px (Lucide or similar), coloured `--ink-muted`. Brand icons (X, GitHub, LinkedIn, YouTube) are simple glyphs, not coloured logos.

## Open questions
- Accent hue: the restrained blue is a placeholder; swap it in `tokens.css` if you have a preference.
- Site name and version tag for the top-left mark (PRD hub question).

## Thoughts wall (/thoughts)
A physical wall of sticky notes, the one place with richer motion. Specs: docs/specs/thoughts-wall.md, docs/specs/thoughts-v2.md.
- **Wall**: an infinite canvas. `--surface-sunken` with a dot grid (`--line-strong`, `--wall-grid` pitch that scales with zoom) inside a hairline-bordered, `--radius-lg` viewport. Wheel pans, Ctrl+wheel or pinch zooms (25–400%), Space or middle-mouse drag pans; a zoom control (−, %, +, fit) sits bottom right on `--surface` with `--shadow-lift`. Notes and frames are positioned in canvas units.
- **Note**: `--note-size` square by default, resizable 0.75–3x from eight handles (text keeps its size). Five colours (`--note-yellow/pink/green/blue/apricot`), Kalam (`--font-hand`) text, a 4% darker adhesive strip, bottom 30% shaded 5% darker, `--shadow-note`. New notes get a colour that is not either of the last two and favours the least used.
- **Note icons**: one row inside the note's bottom band (colour dot that opens the swatches, pin, delete, "Sent" mark), shown on hover, focus or selection. Nothing floats outside the note.
- **Frame (group)**: dashed `--line-strong` border on `--surface`, name in Geist Sans medium, hover-only delete, resize from all eight handles; it cannot shrink past its notes.
- **Selection**: `--accent` outline (`--select-stroke`, `--select-gap`) on selected notes and frames; corner handles are `--handle-size` squares kept the same size on screen at any zoom. The marquee is an 8% `--accent` fill with a hairline border.
- **Send bar**: a small floating bar under a selection of 1–3 notes or one group, on `--surface` with `--shadow-lift`, holding "Send to Claude". It opens a native-dialog sheet (project, optional ask, preview of the notes in `--font-hand`).
- **Motion** (allowed here only): drop-in (`--drop-scale` to 1 over `--dur-drop`, `--ease-back`), drag lift (`--lift-scale`, `--shadow-note-lift`), Tidy flight (0.85 s quadratic curve, 32 ms stagger, lift at mid-flight), frame outline trace (`--dur-trace`), label type-on at 45 characters per second, a 240 ms camera glide for fit, 100% and +/- (wheel and pinch follow the input directly), and fades on the icon row and Send bar. All of it is skipped under reduced motion (durations are 0 and Tidy places notes immediately).

## Hub extension (extension/)
The Chrome extension writes to Watch notes and uses this system's tokens (imported from design/tokens.css at build).
- **Side panel**: one column on `--bg`, `--space-4` padding. Page title in Geist Sans medium, URL in Mono `--ink-faint`, a primary "Save to Watch notes" button, then the notes editor (`--surface`, hairline `--line`, `--radius-md`, `--text-md`). A one-line status in `--text-xs` (Saved, Editing, Queued (n), token errors).
- **YouTube note box**: a `--surface` card with `--shadow-lift` and `--radius-lg`, centred above the player controls, inside the player so it shows in fullscreen. "Note at 12:34" label (time in Mono), one input pre-filled with the time, a faint Enter/Esc hint. YouTube's root font is 10px, so rem tokens are scaled by 1.6 there. A short toast confirms Saved or Queued.
- **Motion**: the box and buttons only fade (`--dur-fast`); none under reduced motion.

## Today (/today)
First item in the side nav. A Brief | Actions segmented control in the header.
- **Brief**: collapsible `<details>` sections on `--surface` cards (open when they have items), item links in `--text-sm`; warnings in `--danger`, good news in `--accent`. Past briefs listed on the right (stacks under on phone). The email copy uses inline sRGB equivalents of these tokens because mail clients can't load CSS.
- **Actions**: a month grid like Google Calendar (Monday first, 6 weeks), hairline `--line` cells on `--surface`, days outside the month on `--surface-sunken`, today's date in an `--accent` circle. Event chips use the category fills (`--cat-*`, the note colours), max three per cell then "+n more". A chip opens a small popover; a day opens a right-hand panel grouped by category (coloured left rule) and status (Done, Queued for nightly sync, Pending, Failed). Week shows tall cells; Day shows the grouped list. On phone, chips shrink to coloured bars.

## Minimal pass (2026-12-10)
References, from Pinterest: icon-only side rails (Pinterest's own rail), "minimalist dashboard icon set" grids, 3-up onboarding tip cards with paged dots, and one-line accordion rows (title + status chip + chevron).
- **Icon buttons**: secondary actions (close, reopen, open chat, edit, delete, dismiss) are `.icon-btn` only: a 16px Lucide icon at 1.5 stroke, `--ink-muted`, ink on hover. Each has an `aria-label` and a matching `title` tooltip. Only the primary action on a screen keeps a text label.
- **Copy**: one lede per page, max one line. Tile notes and "How it works" lanes move behind a tooltip or an info disclosure (closed by default). Aim for each page home to fit in one screen at 1440x900.
- **Tip carousel** (`.tips`): a small hairline card on each page home showing one shortcut at a time: keys as `kbd` on the left, what it does on the right. Prev/next chevron icon buttons, Mono "n / n", and an X to dismiss (remembered per page in localStorage). Arrow keys move it when focused. No autoplay; reduced motion means no slide, just a swap.
- **Grouped rows** (Loops): one row per project as a `<details>`: chevron, project name, Mono count, the newest "left" line in `--ink-muted`. Open, it lists the 3 waiting chats, then an "Older · n" disclosure.
- **Sticky section headers** (Design): each shelf heading is `position: sticky` under the top bar on `--bg`, with a hairline bottom border. As the next shelf arrives its header pushes the last one out, so one heading shows at a time. Pure CSS, no scroll listeners.
- **Loops layout (after critique, 2026-12-10)**: no page-home chrome. One Mono stat line ("21 waiting · 8 projects · n due"), then Sync and the primary "Add loop" button, then the groups. Tips and How it works sit under the list. Closing a loop shows an Undo bar for 6 s. Dark `--ink-faint` was raised to clear 4.5:1.
- **Contrast floor (2026-12-10)**: `--ink-faint` clears 4.5:1 on every fill it sits on, the active `--pill` included (light 4.6, dark 4.7). `--ink-muted` stays one step darker than faint in light and one step lighter in dark.
