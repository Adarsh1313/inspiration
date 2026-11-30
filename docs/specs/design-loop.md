# Spec: Design loop

Status: ready-for-agent
Source: docs/research/hub-v2-grill.md, "Settled" → Design. Builds on the design library (/design, `cards`, `pnpm` tools, `/enrich-cards`) and Active projects (/projects, `projects`).

## Problem Statement

The design library has no way to tell Adarsh which cards are broken (dead links, missing posters, unenriched), and no loop from the library into his projects: picking references for a project happens ad hoc in chat, nothing records which picks he liked or rejected, and the next suggestion repeats the same mistakes.

## Solution

- **Health:** `pnpm design:health` checks every card (or one card with `--slug`) for a live source link, a poster and clip in storage when expected, enrichment (summary, tags, mood) and the `needs_review` flag. It writes one `design_health` run with the issues found. The capture pipeline runs it for a new card right after the card is saved. /design shows an "n issues" chip in the header that opens the latest run's list, each issue linking to its card. /today reads the same rows later.
- **Picks:** `/design-picks <project>` in Claude Code (no API cost) reads the project's wants / avoid and the library, proposes 3–5 cards with a one-line reason each, shows them in one table, and on approval writes them to the hub as pending picks for that project.
- **Picks on the project card:** /projects shows pending picks under each project card (card title, link to /design card, reason) with Approve and Reject. Reject asks for a short reason (prefilled from the pick) and adds it to the project's avoid list. Only approved picks are listed for building (`/design-picks <project> --approved` prints them for the implementing session).
- **Wants / avoid:** stored in the hub per project, editable from the card menu ("Design wants / avoid"). `/design-picks` and `/hub-tickets` write a `## Wants / avoid` block into that repo's `design/DESIGN.md` when run inside it (replacing the block between markers, never other text).

## User Stories

1. As Adarsh, I want `pnpm design:health` to list broken or incomplete cards, so that the library stays trustworthy.
2. As Adarsh, I want a new card checked as soon as it is saved, so that problems show up while I still remember the source.
3. As Adarsh, I want an "n issues" chip on /design that opens the list with links to each card, so that fixing is one click.
4. As Adarsh, I want `/design-picks <project>` to suggest 3–5 cards with a reason each, so that picking references is quick and grounded in my library.
5. As Adarsh, I want suggestions to respect the project's wants and avoid what I rejected before, so that they improve over time.
6. As Adarsh, I want picks to wait on the project card as pending, so that nothing gets built from a pick I haven't approved.
7. As Adarsh, I want Approve and Reject on each pick, with a reason on reject that feeds "avoid", so that my taste is recorded.
8. As Adarsh, I want to edit a project's wants / avoid on its card, so that I can steer picks directly.
9. As Adarsh, I want the lists written into the project's design/DESIGN.md when Claude works in that repo, so that implementing sessions see them.

## Implementation Decisions

**Schema (one migration)**
- `design_health`: `id`, `ran_at`, `scope` (`all` or a slug), `checked` (int), `issues` (jsonb: `[{slug, kind, detail}]`, kinds `dead-link`, `missing-poster`, `missing-clip`, `not-enriched`, `needs-review`). Owner read; `hub_worker` insert + select.
- `design_picks`: `id`, `project_id` (FK, cascade), `card_slug`, `reason`, `status` (`pending` | `approved` | `rejected`), `reject_reason`, `created_at`, `decided_at`; unique (project_id, card_slug). Owner all; `hub_worker` select + insert.
- `projects`: add `design_wants text[] default '{}'`, `design_avoid text[] default '{}'`. `hub_worker` select (already) — no update grant: only the owner edits lists in the hub.

**Health (`tools/src/design-health.ts` + pure `tools/src/health.ts`)**
- Pure `cardIssues(card, facts)` → issues for one card from facts gathered by the runner (`linkStatus`, `hasPoster`, `hasClip`); tested.
- Runner: reads cards via `HUB_DATABASE_URL`, HEAD-requests source links (5 s timeout, 4 at a time, a 401/403/429 counts as alive since many sites block bots), checks the poster and clip columns (storage objects are not listed), writes one run. `--slug` checks one card. `pnpm design:health` in the root package.
- The capture pipeline calls the runner for the new slug after a successful save (fire and forget; failures only log).

**Picks**
- `/design-picks` command in `design-library/skill/commands/` (installed by `pnpm install:commands`): uses `pnpm design-picks context <project>` (prints project, wants, avoid, recent decisions, and library cards as JSON) and `pnpm design-picks add <project> <slug> "<reason>"`; `--approved` prints approved picks. It writes the wants / avoid block into `design/DESIGN.md` when cwd is the project's repo.
- Pure `wantsAvoidBlock(wants, avoid)` and `replaceBlock(markdown, block)` (between `<!-- hub:wants-avoid -->` markers; appended if missing); tested. `/hub-tickets` gains the same sync step.
- /projects: a "Design picks" strip on each card with pending picks (title, reason, Approve / Reject). Server actions: `decidePick(id, status, rejectReason?)` — reject appends the reason to `design_avoid` (deduped). Approved picks show as a small linked list, collapsed.
- Card menu "Design wants / avoid": a sheet with two textareas (one item per line), saved as arrays.

**Not in this spec:** picking from /design itself, images of picks in /projects beyond the existing card poster thumbnail.

## Testing Decisions

- Vitest: `cardIssues` (each kind; 403 counts as alive), `wantsAvoidBlock` / `replaceBlock` (insert, replace, keeps surrounding text), avoid-list dedupe on reject.
- By hand: run `pnpm design:health`, see the chip count match; add a card and see a new run; `/design-picks inspiration` writes 3–5 pending picks; reject one with a reason and see it in avoid; run in a repo and see the DESIGN.md block.

## Out of Scope

- Auto-fixing broken cards; seed 4c (finishing the 50 seed cards stays its own manual step).
- A nightly picks routine.
- The /today brief (reads `design_health` in its own spec).

## Further Notes

- Grill answers: picks by Claude Code on demand; hub is the source of wants / avoid, synced to repos; health checks card integrity and shows on /design.

## Progress

- [x] **A. Health**: migration (all three schema changes), `cardIssues` + tests, `pnpm design:health` runner, hook after capture save, /design issues chip and list.
- [ ] **B. Picks data + command**: `pnpm design-picks context|add|--approved`, `/design-picks` command, wants / avoid block helpers + tests, DESIGN.md sync (also in `/hub-tickets`).
- [ ] **C. Picks on /projects**: pending strip with Approve / Reject (reject reason → avoid), approved list, wants / avoid sheet.
