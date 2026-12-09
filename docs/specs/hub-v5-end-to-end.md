# Hub v5: end-to-end fix to the canvas

Hub v4 shipped all 8 slices, but the live site doesn't match the approved canvas ("Hub redesign wireframes", claude.ai artifact d855fc70-a54d-4838-ab96-fce47c37ec5f), pages are inconsistent, counts disagree, and most background runs never run. This spec closes every gap in docs/research/hub-v4-gap-audit.md and makes the runs dependable, so the hub is right the next morning without more feedback rounds.

## Decisions (self-grilled, 9 Dec)
1. **The canvas wins** over hub-redesign-v4.md wherever they disagree. Update that spec's wording only where it would mislead.
2. **One morning batch for everything except Jobs.** A single `pnpm runner morning` at 6:00 runs, in order: Loops sync → Projects issue sync → Design batch → Cold email tracking sync → build the brief. Each step catches its own error, logs one line into its own `run_requests` row (kind per step, trigger `morning`), and the batch carries on. The brief is built last so Today reflects the fresh data. The Jobs fetch stays on its own 6:30 task. The Vercel 7:15 brief cron stays as a fallback only.
3. **Tick must be always on.** HubRunnerTick now fires only at logon, so "Fetch jobs now", "Sync loops" and similar buttons wait until the next login. Give it a repeating trigger (every 1 minute, wake to run, don't start a new one while one runs). Before claiming work, the runner waits up to 2 minutes for DNS (the log shows `getaddrinfo ENOTFOUND …pooler.supabase.com` after wake) instead of failing.
4. **Every scheduled task**: "wake the computer to run" and "run as soon as possible after a missed start". HubRunnerLoops and HubRunnerDesign have never run (result 267011). They are replaced by the morning task.
5. **One number, one function.** Each count (new roles, in pipeline, follow-ups due, open loops, open to-dos) comes from one function in lib/ that the sidebar, page tiles, Today's Needs you and the brief all call. No page computes its own.
6. **One page-home component** for Jobs, Loops and Watch notes, matching board 1: header (title = the nav label, one lede, Settings at the right), Main action card, Shortcuts (once), How it works drawn as HTML lanes (You / Hub / Side paths / Remember, open, not a collapsed SVG), and Go-to tiles with a count, a one-line note and a Working (green) / Paused (yellow, count still shown) chip.
7. **One subpage header** for every Jobs tab, matching board 2: ⌂ Home button, breadcrumb "Jobs › <Tab>", tab pills with counts and state dots, and funnel + range + Settings on one row at the right. On a phone the pills scroll sideways and never wrap mid-word.
8. **Honest Jobs fetch.** The 9 Dec fetch saw 1,865 roles and kept 1. Title rules dropped 1,158 Greenhouse roles, and only 1 of 1,464 had a parsed experience, so the experience gate kills almost everything. Fix: when experience is unknown, pass the role and mark it "experience unknown" (don't drop it). Widen the title list to the PM-family titles the role profile names. LinkedIn and Naukri (jobspy with no proxies, always 0) and Cutshort are switched off and shown as "Off" in Settings, not silently 0. Today's run line uses the same "kept" number as the log.
9. **Test and junk rows are archived, not deleted**: tracker rows to my own address or `*.example.com`. Duplicate tracker rows for one thread collapse into one row.
10. **Cold email page** follows board 2b: no Jobs funnel on it. Header shows "Checked at <time>" and ↻ Check now. The flow strip sits under the header. Dates come from the tracker's sent time in IST (fix "sent 14 Dec", first open before sent).
11. **Design** follows board 8: previews only (title, line, shelf and source on hover or focus), "+ Add" opens the paste box, Filter popover adds Variance / Motion / Density only if cards carry those fields (otherwise leave them out and note it in DECISIONS.md).
12. **Projects** follows boards 3–5: title "Projects", "+ Add project", Claude queue strip always shown (empty state "Nothing with Claude"), states Queued / Running / Needs approval / PR open, Send disabled at 0, no fill colour outside tokens.
13. **Look**: one set of state tokens (`--ok` green, `--warn` yellow, `--danger` red) added to design/tokens.css and used for every state chip; count chips keep a space ("Needs follow-up 36"); media queries use the token breakpoint only; remove the dead `.jhome` rule.
14. **Proof before done.** Each slice ends with a browser walk of the pages it touched (desktop and 375 px), a screenshot, and typecheck + tests + build passing, then deploy.

## Slices

### 1. Runs you can trust
- `pnpm runner morning` (decision 2), with tests for step order and "one step fails, the rest run".
- `tools/src/install-tasks` (or the existing install script) rewrites the Windows tasks: HubRunnerTick repeating every minute, HubRunnerSchedule 6:30, HubRunnerMorning 6:00. All wake to run and catch up if missed. Remove HubRunnerLoops and HubRunnerDesign.
- DNS wait before claiming (decision 3).
- Controls show the morning batch's per-step result; "Never run" only when truly never.
- Done when: `pnpm runner morning` runs clean locally, each step writes its row, tasks show the new triggers, and a "Fetch jobs now" click is claimed within a minute.

### 2. Jobs fetch that returns roles
- Decision 8. Log per source stays; Settings shows Off sources.
- Run a fetch locally and record found / kept in the spec.
- **Result (10 Dec, local run):** 4,573 roles seen across 232 boards, 3 kept and added. The drops are the user's own rules, not a bug: title 3,619 (engineers, sales, finance), location 876 (outside India), size 39 (over 1,000 staff, e.g. Stripe), old 35. Window widened 7 → 14 days, title list widened to PM-family, experience unknown passes with an "experience unknown" note, and LinkedIn / Naukri / Cutshort are Off. A normal day will keep a handful because few small India PM-family roles are posted in 14 days; loosening further means changing the India or size rule, which is the user's call. Kept must be more than a handful on a normal day, or the reason must be written down.

### 3. Counts from one place
- Decision 5. Fix: Long view heading count, Needs you vs New mismatch, Jobs Cold email tile vs tracker "Needs follow-up", pipeline tile vs list length, funnel non-monotonic (Started ≥ Sent within a range, counted by the same role set), "and N more" links to the right page.
- Unit tests per count function.

### 4. Page home + subpage header
- Decisions 6 and 7. Apply to Jobs, Loops and Watch notes (new home: "Save a video or page", keys Alt N / Enter, tiles Videos / Pages / All notes).
- Remove the duplicate shortcut blocks. Titles match the nav everywhere (Projects, Watch notes). Design gets the shared header with the ⓘ.
- Relative "Last run 2h ago".

### 5. Jobs pages
- Main action card (Job link, Add role, Fetch jobs now, Last run) at the top of the home; drop "Draft all ready" from the home (keep it in Settings).
- Tile notes: History "skipped, archived and closed roles", tile order as the canvas.
- Pipeline: fix the Swym case (sent but "Not sent"), working logos (fallback initial, not an empty box).

### 6. Cold email
- Decisions 9 and 10. Role and Sent filters work. Status cell reads like the canvas ("✓✓ Opened 3 times", "↩ Replied").

### 7. Today
- Rebuild the stored brief on deploy (and say "rebuilt with the new layout" in History for older days rather than rendering their old shape oddly).
- Brief = Needs you + By page, exactly as board 6. Remove the stray "Updated" line. Overnight runs list the morning batch steps with time, result and a details link.

### 8. Design and Projects
- Decisions 11 and 12.

### 9. Look and consistency pass
- Decision 13. Then run the slop-indicators card, `/impeccable critique` and checklist-design on every page, and fix what they find.
- Final walk of every page at desktop and 375 px, screenshots saved to docs/research/hub-v5-walk/.

## Morning check (what I should see on 10 Dec)
- Today: health all green or a clear reason, a fresh brief in the board-6 shape, Overnight runs showing the 6:00 batch and the 6:30 fetch.
- Jobs: New has the roles the fetch kept, every count matches across pages.
- Loops, Projects, Design show "Last run today".

## Progress
- [x] 1 Runs you can trust (morning batch, tick every minute, wake and catch-up)
- [x] 2 Jobs fetch that returns roles
- [ ] 3 Counts from one place
- [ ] 4 Page home + subpage header (Jobs, Loops, Watch notes, titles, Design header)
- [ ] 5 Jobs pages
- [ ] 6 Cold email
- [ ] 7 Today
- [ ] 8 Design and Projects
- [ ] 9 Look and consistency pass + final walk
