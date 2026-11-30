# Hub v2 grill notes (2026-11-30)

Running record of decisions before `/to-spec`. One spec per area, built in this order:
Thoughts → Watch notes → Design loop → Projects agent → Jobs → Cold email → Morning brief.

## Settled
- Design: finish seed 4c (50 cards). `design:health` runs once, then again whenever a card is added; results show in the brief.
- Design picks land on the project card in /projects as pending, with link and reason; only approved picks get built.
- Each project's DESIGN.md gets a wants / avoid list; rejected picks feed "avoid".
- Cloud routines write drafts only, never send.
- Cold email: the email-tracker extension pushes a summary (recipient, company, sent, first open, last activity) to the hub. No auto follow-ups. A Nudge button queues a follow-up draft for the nightly sync.
- Projects: "Send to Claude" on a day block creates an issue. A nightly routine opens a PR on its own branch, only in repos linked on a card, and never merges.
- Watch: a hub Chrome extension (built from resurface's code) with a side panel, a YouTube fullscreen note box, and article / any-URL capture.
- Thoughts: zoom and pan, resizable notes, group resize from every edge, icons inside the note, multi-select (2–3 notes or a group) with Send to Claude.
- Jobs: import the Claude Sheet (Jobs, Reached Out, Outreach Drafted, YC India) into the hub and retire it. Keep the current hub design and navigation.
- Agent API with a write token limited to jobs, cold email and brief data.
- Contacts: you add 2–5 people per company (name or LinkedIn URL). Lookup is always scoped to the company. Apollo stays on the free plan.
- Extension "Save job" button on LinkedIn and any job page grabs the JD.
- Schedule (IST): Find Tue + Thu 6:30, Action sync 12am (only when there is queued work), Brief 7:15 daily.
- Brief: /today page, collapsible, with a history of past briefs, plus an email.

## Facts found
- Apollo API: search, match and agent all refused on the free plan (28 Nov run), so 18 drafts had no recipient.
- agent-reach 1.6.1 is installed; the `linkedin` channel is not added yet. It supports `jobs` (search) and `read` (JD), public first and signed-in via opencli in a local browser, read-only. It needs the laptop on.
- Cloud routines cannot use your signed-in browser (LinkedIn, Apollo web). Those steps only run with the laptop on.
- Email-tracker keeps recipients in the extension (chrome.storage); the Worker only has tokens and opens.
- Claude's /morning skill covers calendar, email and chat only.

## Current job pipeline (Claude chat + Claude Sheet)
1. Mon/Wed 5:37 cloud task.
2. Part A: LinkedIn alert emails (dry), YC board, Wellfound/Weekday/Cutshort/foundit, ATS `site:` searches → filter (APM/FO/Analyst, 0–2 yrs, India, ≤1000 staff, ≤5 days) → dedupe + Gmail sent check → Sheet Jobs rows.
3. Part B: Approved rows → existing thread? follow-up draft : Apollo contact → founder/HR skill → Gmail draft.
4. Part C: sent/replied sync, follow-ups due, Apollo credits.
5. Digest email.
Breaks: LinkedIn missing, Apollo blocked, approve→draft lag up to 4 days, stale Reached Out, no discard, too many places to check.

## Round 3 answers
- Find is a manual Run button on /jobs, run with the laptop on, because LinkedIn and Apollo are about 80% of the roles. A scheduled fallback runs on Wed and Fri mornings. The first run of the day is fine even though it uses 20–30% of the usage window.
- LinkedIn: only open roles that are a high fit by title and snippet. Paginate normally, no blind scraping.
- Apollo: cap of 20 reveals per run (about 190–200 credits left). For approved roles, first search LinkedIn People to pick the right person, then use Apollo only for the email.
- Resume upload in the hub; drafts attach it.
- Cold email stays its own page; Jobs → Outreach is a filtered view. It syncs from the email-tracker.
- The brief is code-based. Calendar goes in scope as a later improvement.
- Companies tab: every company scraped from every source (LinkedIn, YC, Greenhouse, Ashby, Lever, Wellfound…), filterable by source and YC.
- Inbox: only high-fit new roles, LinkedIn included. Yes/No. Approved → people step → "Draft all" button → each draft links to its Gmail draft, shown next to the JD.
- New: an Actions page in a calendar month view. Each action is an event. Clicking a day opens a right-side panel grouped by category, with Done / Queued for nightly sync / Pending. You check it before logging off; the brief recaps it in the morning.

## Round 4 answers
- Run button → `run_requests` row → the local hub worker (Task Scheduler) runs `claude -p --chrome`, using the real Chrome logins. agent-reach is the LinkedIn fallback.
- Buttons: Find jobs, Find people, Draft all, plus Run all.
- Draft all runs locally right away; the 12am cloud sync catches leftovers. Plus a "Send now" option for a draft you want out immediately.
- Fallback schedule: Wed and Fri at 9:00, skipped if a manual run happened in the last 2 days.
- /today has two views via a segmented filter. Brief: sections that collapse. Actions: month calendar plus a right-side day panel with that day's brief link and actions grouped by category (Done / Queued / Pending / Failed). Wireframe drawn in chat.
- Every hub write logs a categorised action event (Jobs, Cold email, Projects, Design, Watch, Thoughts, Runs).

## Round 5 answers
- The Actions view works like Google Calendar month view: Today button, prev/next month arrows, a month title, a Month/Week/Day view picker, event chips inside day cells ("+n more" when full), and a click on a chip opens that event's detail. A click on a day opens the right-side day panel. The category filter stays.
- Models: no Opus. Sonnet for runs and research. Haiku for basic steps (title filtering, dedupe, status sync).
- Email: Sonnet does the research and writes a structured brief per contact (product hook, 2–3 resume points matched to the JD, one question). Haiku turns that brief into the draft using the founder/HR skill. Compare the first 5 Haiku drafts against Sonnet; if worse, switch drafting back to Sonnet.
- Token savers are in scope: text not screenshots, about 5 pages per search, JD opened only after the title filter, steps run separately.
- Measure the first real run (this week or next) against both the 5h window and the weekly cap, then set the caps.

## Open
- Nothing at the top level. Each area's details get settled while writing its spec (Thoughts: tldraw/FigJam research first).

## Spec order
1. thoughts-v2  2. watch-capture  3. design-loop  4. projects-agent  5. jobs-pipeline  6. cold-email  7. today (brief + actions calendar)
