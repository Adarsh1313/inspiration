# Hub redesign v6: warm desk, one layout system

Source of truth for every decision: `design/page-redesign.md` (10 Dec 2026, commit b89af8e). This spec turns it into slices; where the two differ, that file wins.

## Problem Statement
The hub looks grey and inconsistent. It has five header variants, six column ratios, two ad hoc breakpoints, duplicate CSS rules that override each other, ledes that are computed and then dropped, and actions stranded at page bottoms. Things sit in odd places at odd sizes.

## Solution
A dark-first warm-charcoal desk with a lamp-amber accent and serif titles. Every page uses one header anatomy, one of four templates, one spacing rhythm, one type scale and one of each control. Ten micro-interactions confirm actions and show where things went. The shell layout does not change.

## User Stories
1. As the hub's owner, I want every page to open with the same header, so that I always know where the title, the primary action and the filters are.
2. As the owner, I want one primary action per page, in the header, so that I never scroll to the bottom to find it.
3. As the owner, I want a warm dark theme first and a paper light theme second, so that the hub feels like a desk and not an admin panel.
4. As the owner, I want amber used only for the current thing, focus, the primary button and one key figure, so that it means something.
5. As the owner on Today, I want Needs you large and first with its action on each row, so that I can finish items there.
6. As the owner on Today, I want calendar, overnight runs and health in a quiet side pane, with red only on failure.
7. As the owner, I want a finished Needs you row to collapse with a 6 s Undo, so that nothing asks me to confirm.
8. As the owner, I want the morning email in the same order as Today.
9. As the owner on Design, I want an edge-to-edge masonry wall with titles on hover, so that the visuals are the page.
10. As the owner, I want a card to open in an overlay that grows from it, with arrows and Esc, and /r/ to keep working for deep links.
11. As the owner, I want shelf and mood chips plus search in the Design header, and no shelf list in the sidebar.
12. As the owner on Jobs, I want one header and one tab row on every subpage, one row style, and a funnel with Fetch now in the side pane.
13. As the owner on Cold email, I want threads grouped by who moves next, with check and import in the side pane and the summary as the lede.
14. As the owner on Projects, I want one row per project, with the Claude queue and controls in the side pane and How it works behind an info icon.
15. As the owner on Loops, I want Add loop as the primary action, Sync as an icon, and the due count and tips in the side pane.
16. As the owner on Watch notes, I want a grid of note cards, the same chips as Design, and the extension sheet behind an icon.
17. As the owner on Thoughts, I want the canvas to fill the viewport and standard header buttons.
18. As the owner on Notepad, I want a 40rem serif writing column with icon actions and a quiet Saved word in the header.
19. As a keyboard user, I want j/k, Enter, Esc and / with visible keys, and a clear amber focus ring.
20. As someone with reduced motion on, I want every animation off.
21. As a phone user, I want every page to fit a 375 px screen without sideways scrolling.
22. As the owner, I want empty, loading and error states in plain words, with skeletons shaped like the page.

## Implementation Decisions
- **Tokens** (`design/tokens.css`): warm-cast neutrals in both themes (hue ~75, chroma ≤ 0.008 so surfaces never read brown), lamp amber accent with a separate darker light-theme value that clears 4.5:1 as text, type scale (`--text-title` 2rem), space aliases for the rhythm, breakpoints 48rem and 64rem (written literally in media queries, since CSS cannot read custom properties there), my-motion durations and easings, `--side-w` 20rem, `--prose-w` 40rem.
- **Header**: one `PageHeader` (breadcrumb, title, one primary action and up to two icon buttons, lede, toolbar). All other header markup is deleted.
- **Templates**: `layout-feed`, `layout-side`, `layout-canvas`, `layout-prose`. No page-specific column ratio.
- **Controls**: `Tabs` (sliding underline), `Chip`/`chips`, `Breadcrumb`, `SectionHeading`, card radius `--radius-lg`. The base `.btn` loses its top margin.
- **Motion kit**: press dip in CSS; one sliding indicator shared by sidebar and tabs; `ConfirmButton` swap (1.4 s); `UndoBar` (6 s) and row collapse; grow-from-source overlay; following tooltip; content swap fade; count tween; skeletons; focus ring. CSS transitions where possible; all durations are tokens that become 0 under reduced motion.
- **Behaviour stays**: server actions, data model and routes do not change, except where the decisions say so (`/design/[shelf]` renders the wall with that chip selected; the version label reads package.json).
- **Undo** for Done on Needs you and Long view uses a reverse server action; no confirm dialogs for anything reversible.

## Testing Decisions
- Test external behaviour only. Seams are the existing pure functions under vitest (needs ranking, gallery filtering, counts, cold-email grouping, brief rendering); new grouping or ordering logic goes there with a test.
- Visual behaviour is verified in the browser at 1440 wide and 375 wide, both themes.
- Every slice ends with typecheck, tests and build passing.

## Out of Scope
Shell layout changes, schema changes, new data sources, the Chrome extension, new features not in the decisions file.

## Further Notes
- Page slices each end with an unslop audit (polish mode) and the self-critique gate: tokens only, focus, reduced motion, 375 px, AA contrast.
- Design keeps the tip carousel, under the wall.

## Progress
- [x] 1 Tokens and theme; DESIGN.md rewritten
- [ ] 1b Widen the CLAUDE.md motion rule (blocked: needs Adarsh's own edit or approval)
- [x] 2 Layout primitives (PageHeader, templates, Tabs, Chips, Breadcrumb, SectionHeading) and CSS clean-up
- [x] 3 Micro-interaction kit
- [x] 4 Jobs
- [x] 5 Today (and morning email order)
- [x] 6 Design
- [x] 7 Cold email
- [x] 8 Projects
- [x] 9 Loops
- [x] 10 Watch notes
- [x] 11 Notepad
- [x] 12 Thoughts
- [ ] 13 Review: build, tests (380) and deploy done; login page checked at 1440 and 375. Signed-in pages NOT yet walked in a browser (needs a sign-in), and the critique and checklist passes are still open
