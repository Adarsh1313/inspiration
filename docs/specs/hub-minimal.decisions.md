# Hub minimal pass: grill decisions (2026-12-10)

Input for `/to-spec`. Not the spec itself.

## Goals
- Less text, more icons. Each page should fit on one screen where possible.
- Look at Pinterest minimal-UI references first; record picks in design/DESIGN.md.

## Decisions
1. **Minimal pass:** every secondary action (close, edit, reopen, open chat, delete) becomes an icon button with tooltip + aria-label. Only primary actions keep a text label. Trim helper copy and banners; tighten spacing.
2. **Loops:** group by project. Each project row shows its summary up front and expands (dropdown) to list its chats.
   - The 3 newest sessions per project are "Waiting on me".
   - Older sessions auto-close (reopenable). Dropdown shows the 3 recent plus a closed count.
   - Reason: sessions are switched at ~50-60% context, so old open ones are stale, not pending.
3. **Shortcuts:** a small dismissible tip carousel on each page, showing that page's shortcuts one card at a time (key + what it does), navigable by arrows/dots. The `?` sheet stays as the full list.
4. **Design page:** section subheadings (Sites, Portfolio, Motion, ...). All sections stay expanded; one sticky subheading at the top swaps name as you cross each section.

## Open for design-grill
- Pinterest reference picks for minimal icon-led UI and tip carousels.
- Icon set and tooltip style tokens; carousel and sticky-header specs in DESIGN.md.
