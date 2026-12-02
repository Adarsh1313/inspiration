# Hub v3: make it usable

Source: brain dump of 2 Dec 2026. Goal: a hub Adarsh opens every day because it is fast and shows only what needs him. Agents do the legwork; he approves, steers and applies.

Pipeline map (editable whiteboard): https://claude.ai/artifact/FMcQigS8WJ4fRKaCedHXAw

## Already done (5caf6e4)

- **Perf root cause:** `site/vercel.json` lost `regions: ["bom1"]` on 30 Nov (Today B-C commit), so every server render ran in Washington (iad1) against Supabase in Mumbai (ap-south-1). Each page waits on 2–3 sequential cross-world round trips, plus a `getUser()` call to Supabase Auth in the proxy on every request (prefetches included). With no `loading.tsx`, a click showed nothing until the server finished, so it felt like it needed several clicks.
- Fixed: bom1 restored, proxy uses `getClaims()`, `(app)/loading.tsx` skeleton.
- find-jobs prompt now requires all ten sources, reads years asked from the JD, flags 1–3 yr roles as stretch, and returns per-source coverage. The runner logs role names and coverage.

## Decisions (proposed, confirm in grilling)

### Cross-cutting
- **Counts as an action:** a note, project entry, thought or watch note counts toward Today only if it is non-empty and unchanged for 60 minutes. Same rule everywhere (one helper).
- **Shortcuts:** one `?` key and an info button in the top bar open a shortcuts sheet. Watch notes show their own shortcuts inline under the note box.
- **Speed after the region fix:** client tabs on /jobs (switch views without a server round trip), and pages read only the columns they show.

### Command center (new page, /command, first in the nav)
- One screen that answers "what needs me, and what is running on its own?" across every page.
- One row per area, in this order: Jobs (Inbox, Pipeline, Runs), Cold email, Today, Projects, Design, Watch, Thoughts, Notepad.
- Each row shows the area's pipeline as small steps (e.g. Jobs: Find → Inbox → People → Drafts → Send → Nudge). A step with something waiting carries a count and a CTA ("Approve 3 roles", "Nudge 2 people", "Fix 5 health issues"). Clicking the CTA deep-links to the exact view (`/jobs?tab=inbox`, `/jobs/cold-email?filter=nudge`).
- Two kinds of step, marked differently: **You** (manual action waiting) and **Auto** (an agent will do it; shows next run time or last result). Steps with nothing pending are quiet, so the eye lands on CTAs.
- Urgency uses the same traffic light as nudges: yellow when an item has waited 2+ days, red at 5+.
- An info button beside each area opens a short sheet: what the page is for, its 2–3 main use cases, its automations and when they run, and its shortcuts. Same content reachable from the page's own header, so it doubles as onboarding while the hub is new.
- Data: one server read (`readCommandCenter`) doing parallel count queries in bom1; no list payloads. Counts reuse the same helpers each page uses so numbers never disagree (this also fixes the cold email 0).

### Today
- Actions: stronger category colours (meet contrast on dark), calendar takes the full width when no day is open; the day panel is an overlay that closes on outside click / Esc instead of staying open.
- Brief: see R1 (pending items move to the Command center; the brief shows only new and done). Max 5 past briefs shown.
- Past briefs carry their date ("Tuesday 1 December"); an open past brief is clearly marked as past (label + tinted frame).
- **Build now** rebuilds today's brief from the last 24 hours of hub activity and saves it. It does not email; only the 7:15 cron emails.
- A Claude queue strip: what agents did today, one-line Haiku summary each, done / picked up.

### Jobs (biggest)
- **Inbox:** right-side drawer per role: readable JD (paragraphs, bullets), years asked as a big chip, fit note, apply link, Yes / No. Imported roles get years asked + fit filled by the next run.
- **On Yes:** find people + brief + draft run on their own; the role lands in Pipeline with drafts ready. The human steps are approve and send.
- **Pipeline:** grouped by company (from email domain or subject), people inside. Reached-out people need no name/LinkedIn/email fields. People needed: add several people, each with a role (founder / HR / PM) that picks the email skill.
- **Companies:** a "reach out later" list: name, one line on what they do, YC batch, site. No LinkedIn URL column.
- **Runs:** each run expands to roles found (linked), coverage per source, Inbox adds, cost (API-equivalent; on Pro it uses session limit) and session usage before/after if the CLI exposes it.

### Cold email
- Fix the 0 count (investigate: nav count vs outreach query).
- Default view: only threads linked to a role. Everything else (needs follow-up, open) behind a filter; the email tracker dashboard owns the rest. Drop non-job emails by subject.
- Nudge shows days waiting, with a left stripe: yellow at 2 days, red at 5.

### Projects
- UI/UX pass: less scrolling, fixed button positions, labelled links (GitHub, Live site → landing page, Local).
- Check and update the 8 active projects' live / repo links.
- **Send to Claude** creates a Claude session in that project (Haiku reads the code and the note, writes a structured GitHub issue). No raw issue from the note.

### Design
- Senior-UX pass on /design and the sidebar: grouped filters with labels, consistent spacing, built from the reference source rather than borrowed components.
- Health checks: show what each issue is and a one-click fix (enrich-cards) instead of a bare count.

### Thoughts (feasibility, answer: yes)
- A group maps to a project folder. Send to Claude writes a `claude_requests` row; the laptop runner opens `claude -p` in that folder and resumes the group's stored session id (first time: grill-style questions written back to the hub for you to answer, since headless runs can't chat).
- Traffic light per note/group from request status: yellow = waiting on you, green = done, check it.
- Cost: Haiku for routing and summaries is small; a Sonnet grill or build turn costs a slice of a Pro session each. Batch sends per group to keep it down.

## Settled (Adarsh: "I trust the proposed edits"; quality bar is design, performance and pipeline)
1. ~~Batch Yeses into one evening run.~~ Revised in review (R2): Yes queues people + drafts at once, debounced 10 minutes so several Yeses share one run.
2. Stretch roles (1–3 yrs) show in the Inbox with a "Stretch" chip; 3+ yrs never reach it.
3. Thoughts → Claude: a group maps to the hub project with the same name; an unmatched group asks once (picker) and remembers.

## Quality bar (every slice)
- Design: run the design-library skill first, follow design/DESIGN.md + tokens only, then my-motion / emil-design-eng review and `/impeccable polish`. Slop-indicators card last.
- Performance: every page renders from bom1 with one parallel read; tabs and drawers are client-side; LCP under 2.5 s on 4G.
- Pipeline: every automated step logs what it did to Runs and shows on the Command center.

## Review pass (Opus, 2 Dec): revisions that win over anything above

**R1. One source of truth for "what needs me".** The Command center is the home page (`/`). The morning brief email is built from the same `readCommandCenter` read: "new since yesterday" + "done overnight" + the top 3 waiting items with their age. Pending items live only in the Command center (with age and traffic light), so the brief stops repeating them. This replaces the "Ongoing list" idea. /today keeps the Actions calendar and the brief archive (history, not a to-do list).

**R2. Speed over batching for jobs.** Applying early matters, so a Yes runs people + drafts at once (10-minute debounce), not in the evening.

**R3. Send to Claude, end to end (no API key, works with the laptop closed).**
1. Note → Send to Claude → `claude_requests` row `pending`.
2. Draft stage: whichever comes first claims it with a lease (`drafting`, `claimed_by`, `lease_until`): the laptop runner (Haiku, `claude -p` in the project's `local_path`, within a minute if the laptop is awake) or the 12 am cloud routine (clones the repo, laptop not needed). It writes a structured issue draft (problem, evidence in code, proposed fix, acceptance criteria, files likely touched) back to the hub, not to GitHub.
3. You approve the draft in the Command center (edit if needed). The hub creates the GitHub issue with the `hub-agent` label.
4. The next 12 am cloud routine opens the PR. You review and merge.
- New column `projects.local_path`; null means cloud only.

**R4. Laptop closed / asleep (answer: queued work waits, nothing is lost).**
- Sleep: the Task Scheduler ticks stop; queued rows stay `queued`; `StartWhenAvailable` runs the missed Wed/Fri slot on wake. Cloud routines (projects agent, action sync, brief cron) don't need the laptop.
- Gaps found: a run killed by shutdown stays `running` forever; a Pro usage limit marks the run `failed`; a failure in step 3 of run-all throws away steps 1–2's status. Fixes:
  - Heartbeat: every tick writes `hub_settings.runner_seen_at`. Command center shows "Laptop runner offline since 6 pm · 2 runs waiting" with a Run now CTA that works the moment the laptop wakes.
  - Lease recovery: `running` with no heartbeat for 45 minutes → requeued once, then `failed` with the reason.
  - Usage limit: detected from the CLI error → `waiting-limit` with `retry_after`; resumes after the reset instead of failing.
  - Per-step status in `run_requests.steps` so a retry resumes from the failed step.

**R5. System health row** on the Command center: laptop runner, Gmail token (email tracker), LinkedIn session (from the last run's coverage note), last cloud routine run. Red items are CTAs ("Reconnect Gmail").

**R6. Weekly scoreboard** at the top of the Command center: roles approved, emails sent, replies, interviews this week. One line, so the hub is judged by outcomes, not activity.

**R7. 60-minute rule computed at read time:** an item counts when it is non-empty and `updated_at` is 60+ minutes old (or the day has ended). No timers or background jobs.

**R8. More speed:**
- `experimental.staleTimes.dynamic = 30` so going back to a page within 30 s is instant.
- Replace `revalidatePath("/", "layout")` in actions with targeted revalidation (it re-renders every page after any save).
- /jobs tabs switch on the client from one read.
- Measure TTFB on 3 pages before and after; target under 400 ms from India.
- Auth: the project already signs JWTs with ES256, so `getClaims()` verifies locally with no network call.

**R9. Cold email linking:** a thread is linked to a role by recipient domain = company domain, else the company name in the subject, else Haiku classifies it in the nightly sync. Non-job threads never enter the hub.

**R10. Stale roles:** an approved role with no outreach after 14 days shows in the Command center as "Still apply, or drop?".

**R11. Inbox triage by keyboard:** J / K to move, Y / N to decide, Enter opens the drawer.

**R12. Design health:** each issue type shows what is wrong and a "Fix with Claude" CTA that queues enrich-cards for just those cards.

## Edge cases to handle (each slice owns its own)
- Two triggers at once: the tick task ignores new instances and claims with `skip locked`; keep both.
- The same role from two sources: one canonical key, sources merged; the company key strips "(YC W23)".
- LinkedIn signed out or captcha: coverage notes it; Command center shows a You CTA to sign in; the run doesn't count as success.
- A role closes before outreach: the drawer shows "Posting closed" when the link 404s; R10 also catches it.
- A request sent for a project with no repo: the draft stage stops with "Link a repo first" as a CTA.
- Empty or half-written notes: R7.
- Deleting a note after Send to Claude: the request keeps its own copy of the text (already true: `payload.text`).

## Progress
- [x] Perf: region, proxy auth, loading state
- [x] find-jobs: all sources, coverage, experience filter
- [x] Foundations: R8 speed extras (staleTimes 30 s, targeted design revalidation; TTFB numbers still to measure on the deployed site, needs a signed-in session); R4 runner heartbeat, lease recovery, usage-limit wait, per-step status (migration 0021, applied)
- [x] Command center: home page, pipeline rows with You / Auto steps, CTAs with deep links, traffic lights, info sheets, health row (R5), scoreboard (R6), brief built from the same read (R1) (UI not checked in the browser: needs a signed-in session)
- [x] Send to Claude pipeline (R3): lease, laptop Haiku draft, cloud fallback, approve draft → issue (migration 0022 applied; set each project's local folder in its Links form; cloud routine reads `jobs`-scope token; the routine prompt in Claude must be re-pasted from docs/routines/projects-agent.md)
- [x] Jobs A: client tabs (one read, no round trip), Inbox drawer with J/K/Y/N/Enter (R11), years-asked chip + Stretch (migration 0023 applied; UI not checked in the browser)
- [x] Jobs B: Pipeline by company, several people per company each with a role (founder / HR / PM / other) that picks the email skill, mark reached out (migration 0024 applied; UI not checked in the browser)
- [x] Jobs C: Runs detail (roles found linked, coverage table, Inbox adds, cost; session usage not exposed by the CLI so skipped), Companies as reach-out list (about line, YC batch, site; no LinkedIn). Migration 0025 applied; runner now stores run results + years_asked + about/site (UI not checked in the browser)
- [x] Jobs D: Yes queues an `after-yes` run (find people → brief → draft Gmail drafts), 10-minute debounce shared by several Yeses; runner honours `not_before` (migration 0026 applied; you still approve and send)
- [x] Cold email: nav count was hard-coded 0, now the same nudge list as the Command center (role-linked, due); default view is role emails; waiting-days with yellow 2 d / red 5 d stripe (UI not checked in the browser; R9 linking rules and subject-drop for non-job threads left to the nightly sync)
- [x] Today: stronger category tokens (light + dark), full-width calendar with a day overlay (Esc / outside click / X), dated past briefs with a Past label (max 5), Claude queue strip; Ongoing list dropped per R1 (UI not checked in the browser)
- [x] Cross-cutting: R7 `isSettled` (non-empty + 60 quiet minutes or day ended) wired to project day notes in the Today calendar (thought notes and watch notes have no updated_at yet, so they still log on send/save); shortcuts sheet on `?` and a top-bar button (UI not checked in the browser)
- [x] Projects: labelled links (GitHub / Live site / Local) with "Add" prompts for missing ones, Links form now has the missing Local folder field (it was absent, so the Haiku draft stage could never find a path) and a Live site field (migration 0027 applied). Links checked: all 7 repos exist on GitHub; FamilyAtlas repo set to family-atlas; Inspiration live site and local folder set. Other live sites and local folders are unknown: fill via Edit links. Send to Claude via Haiku was built in the R3 slice. Less scrolling / fixed button positions not done (UI not checked in the browser)
- [x] Design: filter rows labelled (Source / Tags / Mood) with a Clear-all link; health issues grouped by type with what/how text and a "Fix with Claude" CTA (R12) that queues an `enrich-cards` run (migration 0028 applied; runner `enrich` step + docs/routines/design/enrich.md; applies without a second approval). Sidebar shelf nav untouched (UI not checked in the browser)
- [x] Thoughts: a group sends to its remembered project (else the project with the same name; remembered after the first send, migration 0029 applied), traffic light per sent note from its request (yellow waiting for you, grey with Claude, green done). NOT built: the laptop opening `claude -p` in the folder and resuming a stored session id with grill questions written back; Send still goes through the existing draft → approve → issue → PR path (UI not checked in the browser)
