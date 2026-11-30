# Spec: Today (morning brief + actions calendar)

Status: ready-for-agent
Source: docs/research/hub-v2-grill.md (Settled → Brief, Schedule; Round 3 Actions; Round 4 /today views and action events; Round 5 calendar). Reads data from every other area (Jobs, Cold email, Projects, Design, Watch, Thoughts, Runs).

## Problem Statement

Adarsh has to visit every page to know what happened overnight and what needs him today, and there is no record of what the hub (and its routines) did on a given day. Before logging off he can't check what is queued for the nightly sync.

## Solution

- **Action events:** every hub write logs one categorised event (Jobs, Cold email, Projects, Design, Watch, Thoughts, Runs) with a title, status (Done / Queued / Pending / Failed), a link, and the day (IST).
- **/today**, new nav item at the top, with a segmented control: **Brief** | **Actions**.
- **Brief:** built by code (no Claude) at 7:15 IST by a Vercel cron, stored, and emailed to Adarsh via Resend. Sections collapse: Needs you (Inbox roles, pending Claude requests, pending design picks, follow-ups due), Overnight (runs, PRs opened, drafts made, nudges drafted), Cold email (opens and replies since yesterday), Design (health issues), Notes (Watch and Thoughts activity), Yesterday (count of actions by category, Failed listed). A history list shows past briefs by date. "Build now" rebuilds today's brief.
- **Actions:** a month calendar like Google Calendar: Today button, previous / next arrows, month title, a Month / Week / Day picker, event chips in day cells with "+n more" when full; a chip opens that event's detail; a day click opens a right-side day panel with that day's brief link and its events grouped by category, then by Done / Queued / Pending / Failed. A category filter stays above.

## User Stories

1. As Adarsh, I want a morning brief at 7:15 in my inbox and on /today, so that I start the day knowing what needs me.
2. As Adarsh, I want brief sections that collapse, so that I read only what matters.
3. As Adarsh, I want past briefs by date, so that I can look back.
4. As Adarsh, I want every hub action logged with its category and status, so that I can see what happened.
5. As Adarsh, I want a month calendar of actions with chips and "+n more", so that the month reads at a glance.
6. As Adarsh, I want Week and Day views, so that I can zoom in.
7. As Adarsh, I want a day panel grouped by category and status, so that before logging off I see what is queued for the nightly sync.
8. As Adarsh, I want a category filter, so that I can look at one area.
9. As Adarsh, I want the brief built by code, so that it costs no Claude usage.

## Implementation Decisions

**Schema (one migration)**
- `action_events`: `id`, `at timestamptz`, `day date` (IST), `category` (`jobs`|`cold-email`|`projects`|`design`|`watch`|`thoughts`|`runs`), `kind` (short machine name), `title`, `detail`, `status` (`done`|`queued`|`pending`|`failed`), `url`, `ref_id`. Index (day). RLS owner-only; `hub_worker` insert/select.
- `briefs`: `day date` primary key, `built_at`, `sections jsonb`, `emailed_at`, `email_error`.

**Logging**
- `site/src/lib/actions-log.ts`: `logAction(supabase, event)` (never throws; a failed log never fails the write). Wired into: Thoughts send, Watch save/append (API and page), Projects approve/reject/send, design picks decisions, health runs, jobs triage/stage/runs, outreach upserts and nudges. The local runner logs `runs` events through hub_worker.

**Brief (`site/src/lib/brief.ts`, pure + tested)**
- `buildBrief(data, day)` → sections `[{ id, title, items: [{ text, url?, tone? }], empty }]` from a plain data snapshot; `briefText(sections)` and `briefHtml(sections)` (inline styles from token values, since email can't load CSS).
- `site/src/lib/brief-data.ts` gathers the snapshot with the service role.
- `GET /api/cron/brief` (Vercel cron `45 1 * * *` UTC = 7:15 IST, `Authorization: Bearer $CRON_SECRET`): build, upsert `briefs`, send with Resend (`RESEND_API_KEY`, `BRIEF_TO`, `BRIEF_FROM`), record `emailed_at` or `email_error`. A server action "Build now" does the same without email.

**Calendar (`site/src/lib/calendar.ts`, pure + tested)**
- `monthGrid(year, month)` (weeks starting Monday, 6 rows), `weekDays(day)`, `chipsFor(events, max)` → `{ shown, more }`, `groupDay(events)` → category → status buckets, IST day helpers.

**UI**
- `/today` page: segmented control in the URL (`?view=brief|actions`, `&m=2026-12`, `&d=2026-12-01`, `&mode=month|week|day`, `&cat=`). Brief view: collapsible sections (`<details>`), history list. Actions view: header (Today, arrows, title, mode picker, category filter), grid, chips coloured by category with tokens, chip popover detail, right-side day panel (native dialog on phone).
- Nav: "Today" first in the side nav. DESIGN.md gets a "Today" section.

## Testing Decisions

- Vitest: `buildBrief` (each section, empty states), `briefHtml` escapes text, calendar helpers (month edges, IST day boundary, "+n more"), `groupDay` order.
- By hand: call the cron route with the secret, see the brief on /today and in the inbox; click days and chips in the calendar; switch Week/Day.

## Out of Scope

- Calendar events from Google Calendar (later improvement); editing actions from the calendar.

## Progress

- [x] **A. Action events**: migration, `logAction`, wired into existing writes.
- [ ] **B. Brief**: `buildBrief` + tests, data gatherer, cron route + Resend + `vercel.json`, Brief view with history and Build now.
- [ ] **C. Actions calendar**: calendar helpers + tests, Month / Week / Day views, chips, day panel, filter, nav item.
