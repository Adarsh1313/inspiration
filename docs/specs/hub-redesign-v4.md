# Hub redesign v4

Source: `design/wireframes/hub-redesign-v4-notes.md` (rounds 2, 3, 4), `docs/run-rules.md`, `GLOSSARY.md`, wireframe canvas boards 6, 8, 9 (https://claude.ai/artifact/TiRA29Z4ATXUJTc9rH4fLa). All decisions are made; this spec only orders the build. Times are IST. Jobs review-count and Skip fixes already shipped (d6745d6).

## Rules for every slice
- Tokens from `design/tokens.css` only, shared shell unchanged, motion light (hover/filter/theme), `prefers-reduced-motion` honoured, slop-indicators check last on UI work.
- Each slice: typecheck, tests, preview check where it renders, tick Progress, commit on `main`, push, confirm Vercel build is Ready.
- Nothing sends, merges or deletes on its own (run-rules 7).

## Slice 1: Command center out + Today
- Delete the Command center page (`app/(app)/page.tsx`), its sidebar link, `components/command/*`, `lib/week.ts`. `/` and `/command-center` redirect to `/today`. Controls (run buttons) and How it works move to their page homes (Jobs, Cold email, Projects, Loops); "This week" is dropped.
- `lib/command-center.ts` is cut down to what Today still needs: health items (Laptop runner, Email tracker, LinkedIn session, Cloud routines) and the "Needs you" counts.
- Today (board 6): header + **Health row** (4 cards; orange when unhealthy with its action link). Left: **Brief** with a History button (past briefs read from `briefs`, no email) holding **Needs you** (max 5, ranked replies > drafts to send > roles to decide > open loops; overflow "and N more" links to the page) then one or two lines per page in words (names capped at 3 then "and N more"; a page with nothing new is left out). Right: **Overnight runs** (time, run, result; no-change and failed runs still show, failed in orange with its one-line reason), **Long view** (open 7+ days: leaves when done at source or on Dismiss), **Calendar** (Google Calendar events if configured, else today's hub dates; simplest option: reuse the existing calendar lib).
- Removed from Today: Actions list/calendar views, Yesterday column, per-email lists, Morning/Brief/Actions tabs.
- Brief builder (`lib/brief.ts`, `brief-data.ts`) rewritten to the words format. Needs you counts exclude parked roles.

## Slice 2: Runs
- Jobs fetch daily 6:30 on the laptop via Task Scheduler with wake-to-run (`tools/scripts/install-runner.ps1`; fix the stale Tue/Thu text). A missed run shows orange in Overnight runs.
- Design morning batch: laptop, in the 6:30 window, only when cards changed since the last run: capture, enrich new/edited cards, health. No change = "no change" row, no run. Drop the 2-hourly capture; keep "Fix with Claude" as manual fallback.
- Brief emailing dropped (cron still builds the brief at 7:15; `RESEND` path removed). Every run logs a row for Overnight runs (new `run_log` use of `run_requests`/`hub_settings`, simplest option).
- Loops stays Claude Code sessions only.

## Slice 3: Jobs home + funnel + Working/Paused
- Home: CTA, shortcuts, How it works on the left; tiles on the right. Funnel Found, Outreach started, Sent, Replied with 7d/15d/30d/All filter; each stage counted by its own event date. Settings button on home and every subpage. Subpages: Home button + tabs.
- Status per tab: green Working (New, Pipeline, History, Cold email), yellow Paused (To be filtered, Companies). Manual per-tab switch in Jobs Settings, stored in `hub_settings`; Paused turns that tab's runs and counts off.

## Slice 4: Cold email rebuild + General tab
- Email Tracker layout: Emails/Stats; Job outreach/General/Archived; filters All, Needs follow-up, Opened, Replied, Not opened, Bounced; search; Role and Sent filters; Columns; Status, To, Subject, Sent, First open, Last activity. Rows are the Pipeline records once sent, so counts match.
- **General** (read-only): December (from 1 Dec) business emails from Gmail Sent that match no role. No Pipeline row, personal domains (gmail.com etc.) left out. Midnight cloud routine/import widened to 1 Dec.

## Slice 5: Design redesign
- Minimal, Linear-like (board 8): shelf rail with short names + hover one-liner, previews-only grid, one Filter popover (Source, Tags search, Mood) + search + Add, active filters as removable chips. Hover: clip plays, title, one line, shelf, source. Card page unchanged. Draft/Media pending badges move into the card; health issues go to Today's Long view. Info icon opens the design-process flow (board 9).

## Slice 6: Projects
- Info icon beside the title: flow on hover (Make issue = Claude Haiku drafts it). Multi-select to-dos with "Send N to Claude" into the existing queue; each sent item stores its Claude Code session link; Done shows PR + chat links. Claude queue: one line per item. The midnight routine opens PRs and writes the session link back.

## Slice 7: Thoughts
- Info icon between title and subheading showing the how-it-works diagram on hover. Page otherwise unchanged. Notepad unchanged.

## Slice 8: Back up and delete old data
- Back up pre-2026-12-06 (IST) rows to `backups/pre-2026-12-06.json`; verify counts. **Stop and get an explicit yes** before deleting. Delete old job_postings, companies, contacts, notes, note_groups, claude_requests, project_entries; keep any pre-6-Dec role with a December email plus its contact and company; keep projects, design cards, watch_items.

## Ambiguities resolved (simplest option)
- Overnight runs data: read `run_requests` + `source_runs` + `action_events` of the last 24 h; no new table.
- Calendar: existing `lib/calendar.ts` categories reduced to today's and the next 7 days' hub dates.
- Working/Paused stored as `hub_settings` keys `tab_paused:<tab>`.

## Progress
- [x] 1 Command center out + Today
- [x] 2 Runs (daily 6:30 Jobs fetch with wake-to-run, Design morning batch, drop brief email)
- [x] 3 Jobs home + funnel + Working/Paused
- [x] 4 Cold email rebuild + General tab
- [ ] 5 Design redesign
- [ ] 6 Projects (info icon, multi-select Send N to Claude, session links)
- [ ] 7 Thoughts info icon
- [ ] 8 Back up and delete old data (deletion only after explicit yes)
