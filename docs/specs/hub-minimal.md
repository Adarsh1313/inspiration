# Hub minimal pass

Decisions: docs/specs/hub-minimal.decisions.md. Design rules: design/DESIGN.md, "Minimal pass".

## Why
Pages are text-heavy and need scrolling. Loops shows every stale session as open or waiting, because sessions get switched at about 50-60% context. The Design page reads as one flat grid.

## Slices
1. **Loops by project.** `groupLoops(loops)` (pure, tested): one group per project, newest first. The 3 newest non-closed loops are "waiting"; everything else is "older". The board renders a `<details>` row per project (name, count, newest left line) and, inside it, the 3 chats plus an "Older · n" disclosure. Reopen sets status `waiting` (pinned). The loops sync auto-closes `open` loops beyond the 3 newest per project. Pinned `waiting` loops are never auto-closed.
2. **Icon-only actions.** Loops: Close, Reopen, Open chat and Add become icon buttons with aria-label + title. Page homes: the "How it works" lanes move into a closed disclosure behind an info icon; tile notes become tooltips; drop the "Main action" label.
3. **Shortcut tips.** Replace the Shortcuts card on page homes with a `TipCarousel`: one shortcut per card, prev/next, n / n, dismiss X (localStorage per area), arrow keys. The `?` sheet is unchanged.
4. **Design sections.** /design renders `groupByShelf` with `ShelfSection` per shelf. `.shelf-head` is sticky under the top bar, so the visible heading swaps as you scroll.

## Out of scope
New data columns, Pinterest scraping into the library, and motion beyond the DESIGN.md budget.

## Progress
- [x] 1. Loops by project
- [x] 2. Icon-only actions and lighter page homes
- [x] 3. Shortcut tip carousel
- [x] 4. Design sticky section headers
