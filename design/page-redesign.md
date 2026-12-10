# Hub redesign: decisions (2026-12-10)

Adarsh doesn't like the current UI. It is grey, it is inconsistent, and things sit in odd places at odd sizes. This file holds every decision for the redesign, so `/to-spec` can turn it into slices.
On 10 Dec Adarsh asked for the recommended option everywhere: decisions 1–4 of the shell, Today and Design he picked himself, and the rest follow the recommendations.
Inputs: a layout audit of every page (summarised under "What's wrong today"), plus layout best practice from the sources listed, my-motion, emil-design-eng and unslop.

## Direction (unslop's five lines)
- **Product:** Adarsh's private morning desk. It tells him what needs him today, then holds his design refs, job hunt, outreach, projects and notes.
- **Character:** warm, exact, unhurried.
- **World:** a writing desk at night, with charcoal paper, ink and a desk lamp. The neutrals carry a slight warm cast and the accent is lamp amber.
- **Moments:** the Design wall (real posters, full colour) and Today's Needs you list (large serif type). Everything else stays quiet chrome.
- **Signature:** a thin amber ink rule. It marks the one current thing on a page: the active nav row, the selected tab, the focused Needs you row and the open card. It is used nowhere else.

## Shell-wide decisions
1. **Problem:** the hub is too plain and grey. It reads like an admin panel and every page looks the same.
2. **Character:** warm paper with bold serif headings. It should feel like a personal notebook, not a dashboard.
3. **Shell:** the layout stays as it is (top bar, sidebar, content), per the Hairline rule, restyled warm with serif titles.
4. **Theme:** dark first. Warm charcoal neutrals that read as near-neutral with a warm cast, not brown. Unslop's rule holds: surfaces never read as orange or brown, and the warmth lives in the accent and the moments. Warm paper light comes second.
5. **Accent:** lamp amber replaces the placeholder blue. It is used only for the signature rule, focus, the primary button and the one key figure.

## Layout system (the consistency fix)
Sources, all open and well established:
- Every Layout's composable primitives (Stack, Cluster, Sidebar, Switcher, Center): https://every-layout.dev
- GitHub Primer's `PageLayout` and `PageHeader` components, which give one fixed header anatomy across every page: https://primer.style/components/page-header (source in github.com/primer/react)
- Material 3 canonical layouts (feed, list-detail, supporting pane): https://m3.material.io/foundations/layout/canonical-layouts
- Refactoring UI (space shows grouping, hierarchy comes from size and colour rather than weight, fewer sizes)
- Utopia's fluid type and space scales: https://utopia.fyi
- Unslop pass 1 (4px grid, same thing at the same size, nav rows 32–36px)

What these sources agree on, and what we adopt:
1. **One page header, always the same anatomy** (Primer PageHeader). The order is: optional breadcrumb, then a title row (serif title on the left, at most one primary action and two icon buttons on the right), then a one-line lede, then an optional toolbar row (tabs, chips, search, secondary actions). Every page uses the shared `PageHeader`. `.dhead`, `.chead`, `.jsub`, `watch-head` and `HomeHeader` are deleted.
2. **Four page templates and nothing else** (Material canonical layouts):
   - **Feed:** a full-width wall or grid, used by Design and Watch notes.
   - **List + side pane:** main column plus a fixed 20rem right pane, used by Today, Jobs, Cold email, Projects and Loops.
   - **Canvas:** fills the viewport under the header, used by Thoughts.
   - **Prose:** a 40rem reading column, used by Notepad, the card page and the teardown.
   One shared `.layout-*` class per template carries the widths and the breakpoint. No page invents its own column ratio.
3. **One spacing rhythm**, all from tokens:
   - Header to toolbar: `--space-4`.
   - Toolbar to content: `--space-6`.
   - Between sections: `--space-8`.
   - Inside a card: `--space-5`.
   - Between list rows: `--space-2`.
   - Section heading to its content: `--space-3`.
   Space inside a group is always smaller than space between groups.
4. **One type scale with fewer sizes:**
   - Page title: Geist Serif 2rem (up from 1.375rem). The card page title uses the same size, so there is one h1 size.
   - Section heading: one class, Sans medium `--text-md`. It replaces `.tsec`, `.dpicks-label`, `.filter-h` and `h3.tneeds`.
   - Body and meta: Body `--text-base`, Mono `--text-xs` for counts.
   - Display: Needs you rows only, in Serif `--text-lg`.
5. **One of each control:**
   - **Tabs:** a sliding-underline component replaces `.jpill`, `.btab` and the Brief | Actions segmented control.
   - **Filter chips:** one chip component.
   - **Breadcrumb:** one component, replacing `nav.crumbs`, the hint back-links, "Jobs ›" and HomeButton.
   - **Section heading:** one, as in point 4.
   - **Card radius:** one value, `--radius-lg`.
6. **Actions live in the header, never at the page bottom.** Re-import Gmail, PageTools and the Notepad bar all move up. The base `.btn` loses its `margin-top`, which removes about 38 overrides.
7. **Two breakpoints only:** 48rem (phone) and 64rem (side pane stacks below the main column). They become tokens.
8. **Clean-up in the same slice:**
   - Delete the duplicate CSS rules (`.jhome`, `.jhome-left`, `.jtiles`, `.cfunnel`, `.jstate`, `.jpill-n`, `.filter-row`) and the dead `.jhome-left .page-tools`.
   - Turn raw rem literals into tokens.
   - Render the ledes that are currently computed and dropped (Cold email, Companies, Jobs subpages).
   - Load the version label from package.json instead of hardcoding it.

## Micro-interactions (my-motion + Emil)
Each one confirms an action or shows where something went. Durations come from my-motion tokens, and every one is off under reduced motion.
1. **Sliding selection:** one indicator glides between the sidebar nav rows and between tabs on every tabbed page (200ms).
2. **Press dip** on every button: scale .97.
3. **Confirm swap:** Done, Send, Save, Sync and Check now turn into a tick and a word for 1.4s.
4. **Done collapses:** a finished Needs you row strikes through, fades and its height closes up. An Undo bar stays for 6s, and nothing asks for confirmation.
5. **Grow from source:** the Design card overlay grows out of the clicked card. Its contents fade in 80ms later, and arrow keys cross-fade between cards.
6. **Content swap:** changing a tab or filter fades the content from .4 to 1 opacity over 140ms, with no slide.
7. **Counts tween** when they change: nav counts and the Jobs funnel.
8. **Following tooltip:** one tooltip slides between the icon buttons in a row.
9. **Skeletons** match the real layout (same header, same rows), so nothing jumps when data lands.
10. **Focus:** a 1.5px amber ring at 2px offset everywhere, plus a soft glow on inputs.
Banned: hover lift or scale on cards, `transition-all`, loops on anything that isn't live, staggered page entrances.

## Clean UX rules (every page)
- One primary action per page, in the header.
- Undo instead of confirm dialogs for anything reversible.
- Every list has an empty, loading (skeleton) and error state, written in plain words.
- Keyboard: `j`/`k` to move through rows, Enter to open, Esc to close, `/` to search. Keys show as `kbd`.
- Page homes fit one screen at 1440x900. Extra detail goes behind a disclosure.

## Today (/today), template: List + side pane
1. **Needs you leads, large.** It is a short list in Serif `--text-lg` at the top of the main column.
2. **Act inline.** Each row carries its one action (Open draft, Reply, Decide role, Done).
3. **A quiet side pane** holds Calendar first, then one-line status for Overnight runs and health, red only on failure. By page and Long view become short lines there. The health row of 4 cards goes away.
4. **The morning email follows the same order:** Needs you first, then the status lines.

## Design (/design), template: Feed
1. **Job:** browsing for inspiration. The visuals are the page.
2. **Wall:** masonry, edge to edge. Posters keep their aspect ratio and titles show only on hover or focus.
3. **Card click:** opens a large overlay above the wall (grows from the card; arrows and Esc work). /r/ stays for deep links and uses the Prose template.
4. **Filtering:** a chip row of shelves and moods plus search goes in the header toolbar. The sidebar no longer expands into shelves. The /design/[shelf] pages become the same wall with a chip selected.

## Jobs (/jobs and subpages), template: List + side pane
1. **One header for every Jobs subpage,** with tabs in the toolbar: Inbox, Pipeline, History, Companies, Saved. Saved and Teardown join the tabs and the breadcrumb.
2. **Main column:** the current tab's list as one row style (company, role, stage dot, age in Mono, one action).
3. **Side pane:** the funnel as a single thin stacked bar with counts, plus the last fetch time and a Fetch now button.
4. **Teardown** opens in the Prose template with a breadcrumb back to Jobs.

## Cold email (/jobs/cold-email), template: List + side pane
1. **Main column:** threads grouped by who owes the next move: "Their turn", "Your turn" and "Nudge due". Each row shows the recipient, the subject, the age and one action.
2. **Side pane:** Checked at, Check now and Re-import Gmail (moved up from the page bottom), plus the flow strip reduced to one line of counts.
3. **The lede renders:** the computed summary shows as the one-line lede.

## Projects (/projects), template: List + side pane
1. **Main column:** one row per project with its name, open issues, the Claude queue count and the last activity.
2. **Side pane:** the Claude queue on top, then Controls. How it works moves behind the header's info icon. PageTools no longer sits at the bottom, and its 22rem and 14rem columns go away.

## Loops (/loops), template: List + side pane
1. **Keep the grouped rows,** one per project. The stat line moves into the lede.
2. **Header:** Add loop is the primary action and Sync is an icon button. The side pane holds the due count and tips.

## Watch notes (/watch), template: Feed
1. **A grid of note cards** (video thumb, title, note count). The extension sheet sits behind a header icon button.
2. **Filtering:** chips in the toolbar, the same component as Design.

## Thoughts (/thoughts), template: Canvas
1. **The wall keeps its richer motion,** which is the one allowed exception. Header actions become the standard header buttons.
2. **The canvas fills the viewport** under the header, replacing the fixed 70dvh.

## Notepad (/notepad), template: Prose
1. **A 40rem writing column** in Serif body for the text. The action bar moves into the header as icon buttons.
2. **Saving status** shows as a quiet word in the header ("Saved", using the confirm swap).

## Order of work (for the spec)
1. **Tokens and theme:** warm charcoal dark, paper light, amber accent, motion tokens, breakpoint tokens and the type scale.
2. **Layout primitives:** `PageHeader` v2, the four `.layout-*` templates, the Tabs, Chips, Breadcrumb and SectionHeading components, and the CSS clean-up.
3. **Micro-interaction kit:** press dip, sliding selection, confirm swap, Undo bar, grow-from-source overlay and the following tooltip.
4. **Pages, worst first:** Jobs, Today, Design, Cold email, Projects, Loops, Watch, Notepad, Thoughts. Each page slice ends with an unslop audit (light-slop polish mode) and the self-critique gate.
5. **Review:** `/impeccable critique`, then `checklist-design`, then `/impeccable polish`.

## Rules this changes
- CLAUDE.md "Motion is light: hover, filter and theme transitions only" widens to cover the micro-interaction list above. Reduced motion is still always honoured.
- DESIGN.md: Feel, Colour, Type, Components and Motion get rewritten in slice 1 from this file.

## Open questions
- Exact lamp amber shade and whether it passes 4.5:1 as text on paper light. Decided in slice 1 using the contrast checker.
- Whether Design keeps the tip carousel. The default is yes, under the wall.
