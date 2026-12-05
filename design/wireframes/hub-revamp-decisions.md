# Hub revamp: decisions from the grill (5–6 Dec 2026)

Input for `/to-spec`. Wireframes: `jobs-email-v2.html` (superseded in layout by the Excalidraw drawings in the session), `pinterest-picks.html` (refs #77 chevron rows, #42 sequence timeline, #44 status folders, #52 nested run log). Projects follows `hub-revamp-v1.html`; it's approved as is.

## Morning flow
Today (run log) → Jobs › New (start or skip) → hub finds people, writes teardown, saves Gmail drafts right away → user sends from Gmail → hub tracks → Cold email (nudges).

## Today
- Window: last 24 hours.
- Jobs run block: one row per portal with seen / passed / new / main drop reasons; a failed portal shows as failed. CTA "Review N new jobs".
- "Overnight across the hub": counts plus a link per area (cold email, job pipeline, design, thoughts/notepad, projects).
- Right rail "Long due": overdue loops plus stale project ideas and issues, oldest first. Each has Done / Snooze 1 day / Open.

## Jobs
- Tabs: **New**, **Pipeline**, **History**. The separate Skipped tab is gone.
- Funnel at top right, with headings: Found → Outreach started → Sent → Replied. Cumulative counts over the same set of jobs, so the numbers only go down. Filter: 7D / 15D / 30D / All.
- Company logo on every row.
- **New** has three sections with one row shape:
  1. From today's run.
  2. **Still deciding**: not decided for 2+ days, oldest at the bottom, with "Skip all 7+ days old".
  3. **Skipped**: collapsed. Undo is possible; cleared after 30 days.
- "Start outreach" is the only yes. Drafting starts right away, with no Draft button.
- **Pipeline** row steps: People → Teardown → Draft → Sent → after-send status (Waiting / Nudge due / Nudged / Replied / Interview / Rejected / Gone quiet). Links per row: Posting, Teardown, Gmail.
- People: up to 3 per job, relevant ones only. The founder is always included, then the hiring manager, then someone close to the role. Each person gets their own Gmail draft. **Only founders get the teardown**, attached to the draft. Others get a plain email. There's an "Add person" row (name, email, role, LinkedIn) for when Apollo finds no one.
- Sent is detected automatically by matching Gmail sent mail to the draft.
- A reply is read by Haiku (cheap), which **suggests** Interview or Rejected ("Replied" when unclear). The user confirms with one click; nothing moves on its own.
- **History**: every cold email sent from Gmail since 1 Sep 2026. Read all sent mail (no label exists), drop personal mail, and match on a company name in the subject or body. Each is matched to a posting if one exists, plus a teardown if one exists, and always the Gmail thread link. Steps: Sent → Nudge 1 → Nudge 2 → reply status. A nudge due is highlighted. Filters: All / Nudge due / Interview / Rejected / Gone quiet.

## Cold email
- Toggle **Jobs | General**.
- Jobs view: buckets as big tabs on top with counts (Nudge now, They replied, Not opened, Gone quiet, Archived), then one table with a single row shape. A row click opens its timeline inline. Every row has Gmail / Draft nudge / Archive.
- "They replied" = a real reply in the Gmail thread. Opens never count.
- Nudges: at most 2. The first after 3 business days, the second after 9 business days. The nudge is drafted as a reply on the same thread and saved as a Gmail draft for review. Reuse the format of the user's earlier nudges.
- Gone quiet = 10+ business days with no reply. It stays in Gone quiet; it's only archived when the user clicks Archive.
- **General**: emails not tied to a role. A plain list, newest first, no buckets, CTA "Open in Gmail". Create this view if it doesn't exist. bharath1112 goes here.

## Command center
- Left column named **Controls**, per category: manual run buttons with last-run time, plus that page's shortcuts. No paste CTAs; paste lives on its own page.
  - Jobs: Fetch jobs now. Cold email: Sync tracking, Re-import Gmail. Projects: Sync issues. Loops, Design, Watch, Thoughts: keys only.
- Shortcuts are drawn as keycaps (a bordered key per letter, e.g. [G] then [J]) next to a plain label, grouped per category. Never one line of monospace text.
- Right column "How it works": an accordion with one row per page, one open at a time. An open row shows **one Excalidraw-style image per page**, not a mini wireframe. The image holds:
  - The page's purpose in one line.
  - An end-to-end flow covering every option on the page: each button or choice and where it leads, including side paths (none found, skip, undo, timeouts).
  - Two lanes or colours: what the hub does vs what the user does.
  - A "Remember" box with rules, thresholds and gotchas.
  - This is where gaps are meant to show.
- Sidebar has a "Command center" link (done, uncommitted, `site/src/components/nav-items.ts`).

## Mobile
- Used on the phone sometimes, mainly to check email and jump to Gmail. Cold email must work on a phone; the other pages can be desktop-first.

## Known bugs found
- Funnel: each band counted a different set of jobs (7 days / all time / all mail). Fix is cumulative counts over one set of jobs (`site/src/lib/jobs/funnel.ts`).
- "Reply now" trusts the tracker's `replied` flag, which is set without a real reply (`site/src/lib/outreach.ts` `urgencyColumns`).

## Nudge template (from the user's real nudge)
Sent as a reply on the original thread and saved as a Gmail draft. The user reviews and sends it.

Nudge 1 (3 business days):
```
Hi {first_name},

I know you're busy, so just floating this back to the top of your inbox.

Just a follow-up on my note from {sent_weekday} about the {role} role. Would love to connect if there's still a fit for the role on your team.

Thanks,
Adarsh
```
Nudge 2 (9 business days): same voice, shorter. Spec should propose the wording, e.g.:
```
Hi {first_name},

One last nudge on the {role} role at {company}. If the timing's off, no worries at all. Happy to stay in touch.

Thanks,
Adarsh
```
General outreach (no role): replace "about the {role} role ... on your team" with "about {subject_topic}".
