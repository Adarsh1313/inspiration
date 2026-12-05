# Spec: Jobs redesign (funnel home, To review, Companies, settings drawer, cold email views, Apollo sync)

Status: done
Source: wireframes (Claude artifact 38322575-f867-4327-a467-5f7a7333fd89: Main, Inbox, ColdEmail, Companies, Settings), the user's decisions in the hand-over brief, docs/research/jobs-pipeline-sources.md. Replaces the tab layout from docs/specs/jobs-pipeline.md; the data model, runner and agent API from that spec stay.

## Problem Statement

/jobs is five tabs (Inbox, Pipeline, Companies, Runs, Saved) and the Inbox sorts by a "fit" score the user does not trust. The user rejects mostly for one reason, "too senior", and wants to see where every role sits in one top-to-bottom funnel with a plain to-do list beside it. Links the bot saw but could not open vanish. Cold email has no way to hide a finished row and mixes job emails with general ones. Companies is a big table nobody visits.

## Solution

- **Jobs home** (`/jobs`): a funnel on the left, bands top to bottom: Found, To review, Shortlisted, Need contacts, Email ready, Sent, Replied, Interview. Band widths are fixed (shape), numbers are live, a band with something waiting on the user is marked. Clicking a band opens that list. On the right, "Today, in pipeline order": one plain line per stage that has work, same order as the funnel. A paste bar at the bottom adds a role by link. The old Needs-you cards and tabs row are gone.
- **To review** (`/jobs/review`) replaces the Inbox. No fit score. Experience is the filter: groups "Says 0–2 yrs", "Doesn't say" (shown by default, marked), "Looks senior" (hidden, count shown). Each card shows the line it used as evidence. Experience is found in this order: the board's own field (YC `minExperience`, Naukri "0-2 Yrs"), a regex over the JD, Haiku reading the JD (min years + quote), then title words (Senior, Sr, Lead, II, III) which mean "looks senior".
  - **Unchecked links**: every link the bot saw but could not open is stored (title, company, link, source) and listed as a lane. Y pulls one in as a shortlisted role, N dismisses it.
  - **Added by me**: roles pasted on the home or captured with Alt+J on any job page.
  - Keys: J/K move, Y shortlist, N not for me. N asks for a reason (too senior, wrong domain, other) and stores it.
- **Stage lists** (`/jobs/stage/<key>`): Shortlisted, Need contacts, Email ready, Sent, Replied, Interview reuse the pipeline rows (people, drafts, stage picker). Found opens To review with all groups; Sent and Replied open Cold email filtered.
- **Companies** (`/jobs/companies`): a lookup book. Search, four columns (company, people, last contact, links), default filter "Has contacts", "Copy list for a friend" (plain text to the clipboard), a side panel with all people and notes plus "+ add person".
- **Settings drawer**: one ⚙ button in the page header opens a right-hand drawer. Its sections depend on the page: Jobs (what I'm looking for, sources with last-run kept/seen, runs with "Find jobs now" and the last runs, resume, agent tokens), Cold email (follow-up rules, drafting, tracker). Shared bits are edited once.
- **Cold email**: Archive on every row (hides it, keeps history), an Archived view with Unarchive, a General outreach view for emails not tied to a role, Job outreach as the default view. Urgency columns: Reply now, Follow up, Waiting.
- **Apollo contacts**: a one-off read-only sync of the user's saved Apollo contacts into hub contacts, using `apollo_contacts_search` only. No enrichment or people-match, so no credits are spent.

## User Stories

1. As Adarsh, I want one funnel showing where every role is, so I stop checking five tabs.
2. As Adarsh, I want a plain task line per stage in funnel order, so I know what to do today.
3. As Adarsh, I want To review grouped by experience with the line that proves it, so I can reject too-senior roles in seconds.
4. As Adarsh, I want roles that don't state experience still shown, marked, so a good one is not hidden.
5. As Adarsh, I want every link the bot could not open kept, so I can triage by hand.
6. As Adarsh, I want N to ask why, so the system learns what I reject.
7. As Adarsh, I want Alt+J on any job page to save it, so Wellfound and others join the same list.
8. As Adarsh, I want to archive cold-email rows and see them again later, so the list stays short.
9. As Adarsh, I want general outreach separate from job outreach.
10. As Adarsh, I want Companies to be a quick lookup with people I know, and a copyable list for a friend.
11. As Adarsh, I want my Apollo contacts in the hub without spending credits.

## Implementation Decisions

**Schema (migration 0030)**
- `job_postings`: `years_min int`, `years_max int`, `exp_evidence text`, `exp_source text` (`board|jd|llm|title|none`), `exp_bucket text` (`junior|unknown|senior`), `reject_reason text` (`too-senior|wrong-domain|other`), `added_by_me boolean`. `stage` gains `interview`.
- `unchecked_links`: `id`, `url unique`, `title`, `company`, `source`, `reason` (`blocked|no-jd|no-date|other`), `seen_at`, `status` (`new|pulled|dismissed`), `reject_reason`.
- `outreach_emails.archived_at timestamptz`.
- `contacts.apollo_id text unique`, `contacts.source text`; `companies.jobs_url text`.
- RLS owner-only; `hub_worker` select/insert/update. Applied to the `hub` Supabase project like migrations 0012–0029 (additive only).

**Pure logic (tested)** in `site/src/lib/jobs/experience.ts`: `parseYears(text)` (ranges, "3+", "fresher"), `fromBoardField`, `fromJd`, `fromTitle`, `bucketFor`, `resolveExperience` (the order above, returns `{min, max, evidence, source, bucket}`), `groupReview`. In `funnel.ts`: `funnelBands(data)` and `todayTasks(data)`. In `job-html.ts`: `jobFromHtml(html, url)` (JSON-LD JobPosting, og:title fallback) shared by paste and tests.

**Routes**: `/jobs` home, `/jobs/review`, `/jobs/stage/[key]`, `/jobs/companies`, `/jobs/saved` (the old paste list stays, linked from the drawer), `/jobs/cold-email` (views via `?view=job|general|archived`). `/api/ext/jobs` accepts the Alt+J payload (`jsonld`, `jd_text`, `url`, `title`, `company`, `years`) and runs `resolveExperience`.

**Design**: tokens only, the shared shell, no italic accent words, no new motion beyond hover and the existing drawer slide. The funnel is plain CSS (`clip-path`-free bands with fixed widths).

## Testing Decisions

- Vitest: `parseYears`, `resolveExperience` order and buckets, `groupReview`, `funnelBands`, `todayTasks`, `jobFromHtml`, outreach view filters (job/general/archived), friend-list formatter.
- By hand in the preview browser: funnel renders and links, To review keys and N reason, drawer sections per page, archive round trip, Companies filter and copy.

## Out of Scope

- To-read / To-do capture (Alt+R), a later spec.
- Paid Apollo actions (enrichment, people-match, bulk enrich). Ask first.
- Automatic sending.

## Progress

- [x] **A. Schema 0030 + pure logic**: migration, experience, funnel, job-html, tests.
- [x] **B. Jobs home**: funnel, today list, paste bar, settings drawer, routes.
- [x] **C. To review**: groups, evidence, unchecked links, N reasons, Added by me.
- [x] **D. Stage lists + Companies lookup book.**
- [x] **E. Extension Alt+J capture.**
- [x] **F. Cold email**: Archive, Archived, General outreach, urgency columns.
- [x] **G. Apollo contact sync** (read-only): 28 saved contacts read via apollo_contacts_search, 26 added and 2 matched existing by email; no credits spent. Mapper in site/src/lib/jobs/apollo.ts.
