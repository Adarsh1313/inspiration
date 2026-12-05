# Spec: Hub revamp — Today, Command center, Jobs, Cold email

Status: ready-for-agent
Source: `design/wireframes/hub-revamp-decisions.md` (source of truth; wireframes `jobs-email-v2.html`, `pinterest-picks.html`). Projects is out of scope; it follows `design/wireframes/hub-revamp-v1.html` and gets its own spec.

## Problem Statement

The Jobs and Cold email redesign (`jobs-redesign.md`) was rejected as cluttered and illogical. Two bugs make it worse:

1. **The funnel lies.** `funnelBands` in `site/src/lib/jobs/funnel.ts` counts each band from a different set: "Found" is last 7 days plus unchecked links, "To review" and "Shortlisted" are all time, "Sent" is all job mail. Numbers go up and down the funnel.
2. **"Reply now" trusts a flag.** `urgencyColumns` in `site/src/lib/outreach.ts` puts every row with `replied = true` in the reply column. The tracker sets that flag without a real reply, so the column is noise.

Beyond the bugs, the morning flow has no spine: nothing shows what the overnight fetch did per portal, drafting needs a button press, there is no founder-only teardown, nudges follow a loose "3 days" rule, and sent mail that never came through the tracker is invisible.

## Solution

Morning flow: **Today** (run log) → **Jobs › New** (Start outreach or skip) → hub finds people, writes a teardown for founders, saves Gmail drafts right away → user sends from Gmail → hub tracks → **Cold email** (nudges).

**The hub never sends email.** It saves Gmail drafts; the user sends by hand; the hub tracks opens and replies.

### Today
Window: last 24 hours.
- **Jobs run block**: one row per portal (seen / passed / new / main drop reasons); a failed portal shows as failed. CTA "Review N new jobs".
- **Overnight across the hub**: counts with a link per area (cold email, job pipeline, design, thoughts/notepad, projects).
- **Right rail "Long due"**: overdue loops plus stale project ideas and issues, oldest first. Each has Done / Snooze 1 day / Open.

### Command center
- Left column **Controls**, per category: manual run buttons with last-run time plus that page's shortcuts. Jobs: Fetch jobs now. Cold email: Sync tracking, Re-import Gmail. Projects: Sync issues. Loops, Design, Watch, Thoughts: keys only. No paste CTAs.
- Shortcuts drawn as keycaps (bordered key per letter, e.g. `G` then `J`) beside a plain label, grouped per category. Never one line of monospace text.
- Right column **How it works**: accordion, one row per page, one open at a time; an open row shows one Excalidraw-style image per page (purpose line, end-to-end flow with side paths, two lanes "hub does" vs "you do", a "Remember" box with rules and thresholds).
- The sidebar "Command center" link already exists (`site/src/components/nav-items.ts`, committed in dd1bc70).

### Jobs
Tabs **New**, **Pipeline**, **History**. The Skipped tab is gone. Company logo on every row.
- **Funnel** top right: Found → Outreach started → Sent → Replied. Cumulative over one set of jobs (numbers only go down). Filter 7D / 15D / 30D / All.
- **New**: three sections, one row shape. (1) From today's run. (2) **Still deciding**: undecided 2+ days, oldest at the bottom, "Skip all 7+ days old". (3) **Skipped**: collapsed, Undo possible, cleared after 30 days. "Start outreach" is the only yes; drafting starts at once, no Draft button.
- **Pipeline**: row steps People → Teardown → Draft → Sent → after-send status (Waiting / Nudge due / Nudged / Replied / Interview / Rejected / Gone quiet). Links per row: Posting, Teardown, Gmail. Up to 3 people per job, relevant only: founder always, then hiring manager, then someone close to the role. One Gmail draft per person. **Only founders get the teardown**, attached to the draft; others get a plain email. "Add person" row (name, email, role, LinkedIn) when Apollo finds no one.
- **Sent** is detected automatically by matching Gmail sent mail to the draft.
- **Replies**: Haiku reads the reply and *suggests* Interview or Rejected ("Replied" when unclear). The user confirms with one click; nothing moves on its own.
- **History**: every cold email sent from Gmail since 1 Sep 2026. Read all sent mail (no label exists), drop personal mail, match on a company name in subject or body. Each row matched to a posting and a teardown when they exist, always with the Gmail thread link. Steps Sent → Nudge 1 → Nudge 2 → reply status; a due nudge is highlighted. Filters All / Nudge due / Interview / Rejected / Gone quiet.

### Cold email
Toggle **Jobs | General**.
- **Jobs view**: buckets as big tabs with counts (Nudge now, They replied, Not opened, Gone quiet, Archived), then one table with a single row shape. Row click opens its timeline inline. Every row has Gmail / Draft nudge / Archive.
- **They replied** = a real reply in the Gmail thread. Opens never count.
- **Nudges**: at most 2. First after 3 business days, second after 9. Drafted as a reply on the same thread, saved as a Gmail draft for review (template below).
- **Gone quiet** = 10+ business days without reply. Stays there until the user clicks Archive.
- **General**: emails not tied to a role. Plain list, newest first, no buckets, CTA "Open in Gmail". bharath1112 goes here.
- **Mobile**: Cold email must work on a phone (used to check mail and jump to Gmail). Other pages are desktop-first.

### Nudge template
Reply on the original thread, Gmail draft.

Nudge 1 (3 business days):
```
Hi {first_name},

I know you're busy, so just floating this back to the top of your inbox.

Just a follow-up on my note from {sent_weekday} about the {role} role. Would love to connect if there's still a fit for the role on your team.

Thanks,
Adarsh
```
Nudge 2 (9 business days, proposed wording):
```
Hi {first_name},

One last nudge on the {role} role at {company}. If the timing's off, no worries at all. Happy to stay in touch.

Thanks,
Adarsh
```
General outreach (no role): replace "about the {role} role ... on your team" with "about {subject_topic}".

## What this replaces

| Existing | Fate |
|---|---|
| `jobs-redesign.md` Jobs home: 8-band funnel + "Today, in pipeline order" list (`funnelBands`, `todayTasks`, `foundLine`, `FunnelView`, `TodayList`) | **Replaced** by the 4-step funnel and the New / Pipeline / History tabs. `todayTasks` and `foundLine` are deleted. |
| `jobs-redesign.md` To review (`/jobs/review`), stage lists (`/jobs/stage/[key]`) | **Replaced** by New (review, Still deciding, Skipped) and Pipeline. Old URLs redirect. Experience buckets, evidence line and unchecked-links lane move into New. |
| `jobs-redesign.md` Companies, settings drawer, paste bar, Apollo sync, Alt+J capture, `/jobs/saved` | **Kept.** |
| `cold-email.md` filter chips and `filterOutreach` list | **Replaced** by buckets. Tracker push (`/api/agent/outreach`), `matchOutreach`, `stageFromOutreach`, `companyFromDomain`, `parseSummaries` **kept**. |
| `jobs-redesign.md` slice F urgency columns (Reply now / Follow up / Waiting), `urgencyColumns` | **Replaced** by bucket logic; `urgencyColumns` deleted after slice B. |
| `cold-email.md` Nudge button, `run_requests` kind `nudge`, 12am sync writing the draft | **Kept**, rules changed (business days, max 2, template). |
| `today.md` Brief + Actions calendar | **Kept** as secondary views. Today gains a Morning view (run log, overnight, Long due) as the default. (Assumption: confirm during slice H if the user wants Brief folded in.) |
| `jobs-pipeline.md` / `jobs-fetchers.md` data model, runner, fetchers, `source_runs` | **Kept**; `source_runs` feeds the run log. |
| `site/src/lib/command-center.ts`, `command-info.ts`, week strip, Health, Scoreboard | **Replaced** by Controls + How it works (slice I). Health strip and week strip stay if cheap, otherwise move below the fold; do not extend them. |

## User Stories

1. As Adarsh, I want funnel numbers that only go down from Found to Replied, so I trust them.
2. As Adarsh, I want "They replied" to hold only real replies, so I never chase a false one.
3. As Adarsh, I want a 7D / 15D / 30D / All filter on the funnel, so I see this week or everything.
4. As Adarsh, I want a gone-quiet bucket that stays until I archive, so nothing disappears on its own.
5. As Adarsh, I want nudges drafted as replies on the same thread after 3 and 9 business days, so following up is one review and one send.
6. As Adarsh, I want General emails in a plain list, so non-job mail stays out of buckets.
7. As Adarsh, I want one row per portal in Today with a failed portal marked, so I know if the overnight fetch broke.
8. As Adarsh, I want "Review N new jobs" on Today, so the morning starts in one click.
9. As Adarsh, I want Start outreach to be the only yes and drafting to begin at once, so I never press Draft.
10. As Adarsh, I want undecided jobs to resurface as Still deciding, with Skip all 7+ days old, so the list does not grow forever.
11. As Adarsh, I want skipped jobs collapsed with Undo, cleared after 30 days.
12. As Adarsh, I want up to 3 relevant people per job, each with their own draft, so I reach founder, manager and a peer.
13. As Adarsh, I want the teardown only for founders, attached to their draft.
14. As Adarsh, I want Add person when Apollo finds nobody.
15. As Adarsh, I want Sent detected from Gmail, so I do not mark it by hand.
16. As Adarsh, I want Haiku to suggest Interview or Rejected from a reply and me to confirm in one click.
17. As Adarsh, I want History of every cold email since 1 Sep, including mail the tracker never saw.
18. As Adarsh, I want Cold email to work on my phone.
19. As Adarsh, I want Long due on Today with Done / Snooze / Open.
20. As Adarsh, I want Controls and How it works in the Command center, with keycap shortcuts and one flow image per page, so gaps in the system show.

## Implementation Decisions

All new components use tokens from `design/tokens.css` only (no raw hex or px). No italic accent words in headings. Motion: hover, filter and theme transitions only, honour `prefers-reduced-motion`. Run the slop-indicators card as the last UI check. Supabase is the source of truth; migrations are additive and applied to the `hub` project like 0030–0034 (next number is 0035).

### Business days
`site/src/lib/business-days.ts` (pure, tested): `businessDaysBetween(from, to)` counting Mon–Fri in IST, `addBusinessDays`. No holiday calendar (note in "Remember"). All nudge and gone-quiet rules use it.

### Slice A: the two bugs and the cumulative funnel (pure + UI)
- New pure `cumulativeFunnel(jobs, window, now)` in `site/src/lib/jobs/funnel.ts`. The set is jobs with `found_at` inside the window (7 / 15 / 30 days or all). Steps, each a subset of the previous **by construction**:
  - Found = set.
  - Outreach started = set ∧ (`outreach_started_at` ∨ Sent ∨ Replied).
  - Sent = Started ∧ (has a sent email, tracker row or Gmail-matched).
  - Replied = Sent ∧ has a real reply (see B).
  Unchecked links are not counted (they are not jobs yet).
- `FunnelRole` gains `outreach_started_at`, `sent_at` (earliest), `reply_at`. Mail is joined per job, not counted standalone.
- `FunnelView` renders the 4 steps with headings and the filter (`?window=7|15|30|all`, default 7). Old 8-band `funnelBands` is removed once New/Pipeline land (slice D/E); until then `/jobs` renders the new funnel above the existing home so the bug fix ships alone.
- Tests: monotone (each step ≤ previous) for random inputs; window edges; a job with a sent email but no `outreach_started_at` still counts in Started.

### Slice B: real replies and Cold email buckets
- **Schema 0035**: `outreach_emails` gains `reply_at timestamptz`, `reply_from text`, `reply_snippet text`, `reply_checked_at timestamptz`, `nudge1_at`, `nudge2_at timestamptz`. Gone quiet is derived, not stored; Archive is its only exit. `job_postings` gains `outreach_started_at timestamptz`.
- `replied` (tracker flag) becomes "tracker says replied" and is **never** used for the They replied bucket. A real reply = `reply_at` set by the Gmail thread check: a message in `thread_id` from someone other than the user, not a bounce (`mailer-daemon`, `postmaster`) and not an auto-reply (`Auto-Submitted`, "out of office"). The check runs in the existing 12am action sync (Gmail connector, same path that writes drafts) and via **Re-import Gmail** / **Sync tracking** controls. `POST /api/agent/outreach/:id/reply` (scope `cold-email`) records it.
- New pure `bucketOutreach(list, now)` in `site/src/lib/outreach.ts` (replaces `urgencyColumns`), mutually exclusive, in this priority: Archived (`archived_at`) → They replied (`reply_at`) → Gone quiet (no reply, ≥10 business days since last send/nudge) → Nudge now (no reply, nudge due per C) → Not opened (no open, no reply, not yet quiet) → else Waiting (shown only under counts as "Waiting", folded into the table when no bucket is picked). Counts feed the tabs.
- Page `/jobs/cold-email`: toggle **Jobs | General**; Jobs view = big bucket tabs + one table, single row shape (person, company · role, subject, sent, opens, status chip); row click opens the timeline inline (Sent → Opened → Nudge 1 → Nudge 2 → reply); row actions Gmail / Draft nudge / Archive. General = plain list, newest first, "Open in Gmail". Mobile layout: tabs scroll horizontally, table rows become cards, actions in a row menu.
- `nudgeList`, `filterOutreach`, `OUTREACH_FILTERS`, `waitLevel`, `needsFollowUp`, `urgencyColumns` removed; callers (nav count `nudges`, Command center, brief data) switch to `bucketOutreach(...).nudgeNow`.
- Tests: reply flag alone never lands in They replied; Gone quiet at 10 business days over a weekend; priority order; bucket counts sum to rows; bounced rows excluded from Waiting.

### Slice C: nudge rules and drafting
- Pure `nudgeDue(email, now)` → `0 | 1 | 2`: 1 if no `nudge1_at` and ≥3 business days since sent; 2 if `nudge1_at` set, no `nudge2_at`, ≥9 business days since **sent**; never a third. Replied or archived or bounced → 0.
- `renderNudge(kind, vars)` in `site/src/lib/nudge-template.ts` with the two templates above plus the general variant. Missing `{role}` falls back to the general variant. Tested for each variable.
- "Draft nudge" queues `run_requests` kind `nudge` with `{ outreach_id, step }`; the sync writes a Gmail reply draft on the same thread using `renderNudge`, then calls `POST /api/agent/outreach/:id/nudged` which now records `nudge1_at` or `nudge2_at` (draft time) and `nudge_status`. Never sends.

### Slice D: Jobs shell, New tab, run-then-draft
- Jobs shell: tabs New / Pipeline / History in the URL (`?tab=`), funnel top right, logo per row (company logo from the existing company record; fall back to the initial).
- **New** (replaces `/jobs/review` and the unchecked-links lane stays inside section 1):
  1. From today's run (jobs found in the last 24 h, undecided).
  2. Still deciding: undecided and `found_at` ≥2 days old, oldest at the bottom; button "Skip all 7+ days old".
  3. Skipped: collapsed; Undo; rows older than 30 days deleted by the nightly sync.
- One row shape: logo, role, company, source, experience chip + evidence line, posting link, Start outreach, Skip. Keys keep J/K, Y = Start outreach, N = Skip (with reason, as today).
- **Schema 0035** also: `job_postings.skipped_at timestamptz`. Triage `no` + `skipped_at` replaces the hidden "no" state; Undo clears both.
- Start outreach sets `outreach_started_at` and queues `run_requests` kind `after-yes` (existing) which now runs find people → teardown (founders only) → drafts with no further click. `after-yes` result surfaces in Pipeline row steps.
- `/jobs/review` and `/jobs/stage/[key]` redirect to `/jobs?tab=new` / `/jobs?tab=pipeline`.

### Slice E: Pipeline with people and founder-only teardown
- Pipeline rows = jobs with `outreach_started_at`. Steps People → Teardown → Draft → Sent → status, each marked done / running / failed / n.a. (Teardown is n.a. for non-founders). Links per row: Posting, Teardown, Gmail.
- **People rule** (pure `pickPeople(candidates, role)` in `site/src/lib/jobs/people.ts`): max 3; founder (`PersonRole = "founder"`) always first, then hiring manager (title match), then someone close to the role (same function or PM/lead). Irrelevant titles (recruiting ops, sales, finance) dropped. Dedupe by email.
- One Gmail draft per person. Founder drafts use the existing `founder-job-outreach-email` skill and attach the teardown; others use `hr-job-outreach-email` with no teardown. Teardown is generated once per company, stored on the company, linked on the row.
- "Add person" inline row (name, email, role, LinkedIn) writes a contact and queues the draft for that person.
- After-send status machine (pure `pipelineStatus(job, emails, now)`): Waiting → Nudge due (via C) → Nudged → Replied → Interview / Rejected (user-confirmed) → Gone quiet.

### Slice F: sent detection and History import
- **Sent detection**: the nightly sync lists Gmail sent mail, matches each to a hub draft (recipient + subject/thread) and marks the draft `sent` with `sent_at` and `thread_id`. If there is no tracker row, it inserts an `outreach_emails` row with `source = 'gmail'`.
- **History import** (one-off + re-runnable via Controls "Re-import Gmail"): read all sent mail since 2026-09-01 (no label exists), drop personal mail, keep when a known company name (hub companies, normalised with `companyKey`) appears in subject or body. Pure `classifySentMail(msg, companies)` in `site/src/lib/outreach-import.ts` returns `{ company, kind: 'job' | 'general' | 'skip' }`; tested with personal, newsletter and cold-email fixtures. Upsert keyed on `thread_id`. Match to a posting (company + one open role) and to a teardown when present.
- **History tab**: rows with logo, person, company · role, steps Sent → Nudge 1 → Nudge 2 → reply status, highlight when a nudge is due, link to Gmail thread. Filters All / Nudge due / Interview / Rejected / Gone quiet.

### Slice G: Haiku reply classification
- When a real reply is recorded (B), the sync sends the reply text to Haiku (`claude-haiku-5-5`) with a fixed prompt returning `{ suggestion: "interview" | "rejected" | "replied", confidence, reason }`. Stored on `outreach_emails.reply_suggestion` (migration 0035 add) with the snippet. Unclear → "replied".
- UI: the Pipeline status chip shows "Suggested: Interview" with Confirm and Dismiss. Only Confirm calls `stageFromOutreach`-style stage change (`interview` stage exists; Rejected maps to `closed` with `reject_reason = 'rejected'`). Nothing moves on its own.
- Cost guard: classify once per reply (`reply_suggestion` not null skips); failures leave "Replied".

### Slice H: Today morning view
- `/today` default view **Morning** (`?view=morning`), Brief and Actions stay as tabs.
- Jobs run block from `source_runs` for runs in the last 24 h: portal, seen, passed, new, top 2 drop reasons (from `blocked / has_date / has_experience` gaps); failed run shows "failed" with the note. CTA "Review N new jobs" → `/jobs?tab=new`.
- Overnight across the hub: counts + link per area from `action_events` (last 24 h): cold email (drafts, nudges, replies), job pipeline (new, drafted), design, thoughts/notepad, projects.
- Long due rail: pure `longDue(loops, projects, now)` merging overdue loops and stale project ideas/issues (`projects.issues`), oldest first; actions Done (closes loop / idea), Snooze 1 day (`snoozed_until`), Open. Schema 0035 adds `loops.snoozed_until` and `projects.idea_snoozed_until` if they do not exist.

### Slice I: Command center — Controls and How it works
- Replace the area rows with two columns. Controls: per category block (Jobs, Cold email, Projects, Loops, Design, Watch, Thoughts) with run buttons showing last-run time (from `run_requests`) and keycap shortcuts from `site/src/lib/shortcuts.ts` (extend the shortcut data with `g`-then-letter navigation if not present). `Keycap` component with token borders. No paste CTAs.
- How it works: accordion (single open), one image per page in `site/public/how-it-works/<page>.svg`, drawn Excalidraw-style (hand-drawn look, two lane colours from tokens, purpose line, flow with side paths none found / skip / undo / timeouts, "Remember" box). One image each for Today, Jobs, Cold email, Projects, Loops, Design, Watch, Thoughts; the Jobs and Cold email images must show every rule above (thresholds 3 / 9 / 10 business days, max 2 nudges, founder-only teardown, nothing sends itself). Alt text carries the same content.
- Remove `AREA_INFO` popovers, Scoreboard and Health only if replaced; do not break the nav counts that read `readCommandCenter`.

## Testing Decisions

- Vitest (pure): `cumulativeFunnel`, `businessDaysBetween`/`addBusinessDays`, `bucketOutreach`, `nudgeDue`, `renderNudge`, `pickPeople`, `pipelineStatus`, `classifySentMail`, `longDue`, reply-record validation.
- Agent routes: scope checks for `/reply` and extended `/nudged`.
- By hand in the preview browser: funnel filter and monotone numbers; They replied stays empty with only a tracker flag; Cold email bucket tabs on a 375 px viewport; Start outreach → drafts appear with no further click; founder draft has the teardown, other drafts do not; Haiku suggestion Confirm and Dismiss; Today run log with a forced failed portal; Command center keycaps, accordion, images.
- Last check on UI slices: slop-indicators card, `/unslop`.

## Out of Scope

- Projects page redesign (own spec, follows `hub-revamp-v1.html`).
- Sending email from the hub, automatic sending, or auto-moving statuses.
- Holiday calendars for business days.
- Paid Apollo actions beyond the existing people search budget (`apolloBudget`).
- Third nudge, click tracking.

## Build notes (decisions made during /implement)

- Migrations are split per slice instead of one 0035: 0035 = `job_postings.outreach_started_at` + `outreach_emails.reply_at` (slice A, the funnel needs both). Jobs already at triage `yes` were backfilled with their first draft time, else `found_at`.
- Slice A replaces the 8 bands with the 4-step funnel right away; `TodayList` stays under it until slice D removes it.
- Found counts every job in the window, skipped ones too. Sent also counts drafts marked `sent` (Gmail-matched), not just tracker rows.
- 0036 (slice B) = `reply_from`, `reply_snippet`, `reply_checked_at`, `nudge1_at`, `nudge2_at`. Old drafted nudges were backfilled as `nudge1_at`.
- Slice B pulled `business-days.ts` and `nudgeDue` forward from C: Gone quiet and Nudge now need them. C keeps the template, the step-aware Draft nudge payload and the `/nudged` change.
- A real reply is judged by the hub, not the sync: the sync posts what it sees to `/reply` and `realReply` rejects my own mail, bounces and auto-replies. "Me" is `ALLOWED_EMAIL`.
- Bounced rows get their own group (collapsed under the table), so bucket counts still sum to rows. A queued nudge is not "due" again, so it drops out of Nudge now until drafted.
- With no bucket picked, the table shows every live email (Nudge now, replied, not opened, waiting, quiet in that order). Archived only shows under its tab. General hides archived rows.
- Mobile: rows turn into cards; the actions sit in the opened row (not a separate menu), since the row already opens on tap.
- The sync's reply check lives in `docs/routines/action-sync.md` step 3b and runs every night, not only when work is queued. `GET /api/agent/outreach?check=replies` lists the threads.
- Slice C: the hub renders the nudge text (`renderNudge`) when you click Draft nudge and puts it in the run payload as `body`; the sync saves it as-is. `/nudged` takes `{ step }` (old syncs without a step get the next unrecorded one). Generic mailboxes (hr@, jobs@ …) get "Hi there".
- Slice C: when neither a role nor a subject is known, nudge 1 reads "Just a follow-up on my note from {day}. Would love to connect if it's of interest."
- 0037 (slice D) = `job_postings.skipped_at`; old `no` rows were backfilled with `found_at`.
- Skipped rows older than 30 days are **hidden, not deleted**: the row's `canonical_key` is what stops the fetcher finding the same job again, so deleting it would bring skipped jobs back.
- "From today's run" = undecided and found in the last 24 h; "Still deciding" = every other undecided role (no gap between 24 h and 2 days). Roles that look senior are held back behind a "Show N that look senior" link, as To review did.
- Start outreach queues `after-yes` with no 10-minute delay; a queued run still absorbs later starts.
- Logos come from the company's domain (or site host) via the Google favicon service, falling back to the first letter. No logo column was added.
- The 8-band funnel, `todayTasks`, `foundLine` and the To review board are deleted; `/jobs/review` and `/jobs/stage/*` redirect. Until slice E, Pipeline shows the old pipeline component; History is a placeholder until F.
- 0038 (slice E) = `companies.teardown_md`, `companies.teardown_at`, `drafts.teardown`. The teardown is markdown stored on the company and shown at `/jobs/teardown/<company id>`; the runner writes it to a temp `.md` file and attaches it to founder drafts.
- The runner's `after-yes` is now find people → **teardown** → brief → draft. The new step prompt is `docs/routines/jobs/teardown.md`. Drafting runs `pickPeople` per role (max 3), so founders get `founder-job-outreach-email` + teardown and everyone else `hr-job-outreach-email`.
- A role has one function, the first that matches (design before product), so a PM is not the hiring manager for a Product Designer. HR/recruiters only fill a slot left empty by the three tiers.
- Add person roles map onto the existing `person_role` values (Hiring manager → `other` with that title, Close to the role → `pm`); no new enum.
- Step states come from the latest `after-yes` run: running while it is queued/working, failed once it finished without that step's output.
- 0039 (slice F) = `outreach_emails.source` (`tracker` | `gmail`), `drafts.thread_id`, run kinds `gmail-import` and `sync-tracking` (cloud only; the laptop runner skips them like `nudge`).
- One endpoint does both jobs: `POST /api/agent/outreach/sent` takes a batch of sent mail, marks matching hub drafts sent (and the role `reached-out`), and keeps cold mail as history. Gmail-only rows use `tracker_id = gmail:<thread_id>`, so a re-import is idempotent; a thread the tracker already has is only filled in, never duplicated.
- Personal mail = free-mail recipient with no known company named. Cold mail to a work address with no known company is kept as General. A company matches by recipient domain, else by its name as whole words (3+ letters, longest wins).
- History's "Nudge due" uses the bucket (so a gone-quiet thread is not also "nudge due").
- The cloud routine's prompt changed (`docs/routines/action-sync.md` steps 3 and 3b); the scheduled routine must be updated with the new text before it does sent detection, the History import or the reply check.
- 0040 (slice G) = `reply_suggestion`, `reply_suggestion_reason`, `reply_suggestion_state` (`confirmed` | `dismissed`), and `reject_reason` gains `rejected`. 0041 lets `hub_worker` read outreach rows and write only the suggestion columns on rows with a real reply.
- Haiku runs on the laptop runner (`claude -p --model haiku`, each `pnpm runner tick`, 5 replies at most), not in the hub: the site has no Anthropic API key. A failed or unsure read (confidence < 0.6) is stored as "replied", so each reply is read once.
- Suggestions show with Confirm / Dismiss in the Pipeline row and in the opened Cold email row. Confirm on a reply not tied to a role only marks it confirmed.
- Slice H: migration 0042 (not 0035) adds `loops.snoozed_until`, `projects.idea_snoozed_until` and `project_entries.done_at`. A project "idea" is a note never ticketed, 7 days old; an "issue" is a ticketed note whose GitHub issue is still open 14 days later (GitHub issues carry no date in `projects.issues`). A loop is long due past its reminder day or after 7 days untouched. Snooze on an idea or issue snoozes that project's notes for a day; Done marks the note done.
- A portal counts as failed when its note says fail / error / timeout / captcha / login, or it saw 0 with a note. "New" in the run log is `shortlisted`; drop reasons come from the gaps blocked, no date, no years, not a fit.
- Slice I: Scoreboard, week strip and Health stay; only the area rows and `AREA_INFO` popovers are replaced. Run buttons: Jobs (Fetch jobs now, Draft all ready), Cold email (Sync tracking, Re-import Gmail), Projects (Sync issues), Loops (Sync loops); Design, Watch and Thoughts have shortcuts only. G then a letter navigates (C, T, J, E, P, L, D, W, H) and shows in the `?` sheet.
- The How it works diagrams are generated from `site/src/lib/how-it-works.json` by `node site/scripts/how-it-works.mjs`; the same JSON is the alt text. An `<img>` cannot read CSS variables, so the SVGs carry the oklch values of the tokens (light and dark via `prefers-color-scheme`). The accordion is single-open through `<details name>`.

## Progress

- [x] **A. Funnel bug fix**: `cumulativeFunnel` + tests, 4-step funnel with 7D / 15D / 30D / All, replaces the 8 bands on `/jobs`.
- [x] **B. Real replies + Cold email buckets**: migration 0035 (reply and nudge columns, `outreach_started_at`), `reply` agent route and Gmail thread check, `bucketOutreach`, Jobs | General page, mobile layout; removes `urgencyColumns`.
- [x] **C. Nudge rules**: business-days helper, `nudgeDue`, `renderNudge` templates, Draft nudge with max 2, Gone quiet.
- [x] **D. Jobs New tab**: tabs shell, logos, From today's run / Still deciding / Skipped, Start outreach triggers drafting, redirects from `/jobs/review` and `/jobs/stage/*`.
- [x] **E. Pipeline**: people picker (max 3), founder-only teardown, Add person, step row, status machine.
- [x] **F. Sent detection + History**: Gmail sent matching, import since 1 Sep with personal-mail filter, History tab and filters.
- [x] **G. Haiku reply suggestions**: classify, Confirm / Dismiss.
- [x] **H. Today morning view**: run log, overnight links, Long due rail.
- [x] **I. Command center**: Controls with keycaps, How it works accordion with one image per page.
