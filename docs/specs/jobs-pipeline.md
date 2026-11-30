# Spec: Jobs pipeline

Status: ready-for-agent
Source: docs/research/hub-v2-grill.md (Settled → Jobs, Agent API, Contacts, Save job, Schedule; "Current job pipeline"; Rounds 3–5). Builds on /jobs (`job_postings`, paste bar), the local hub worker (`tools/`, Task Scheduler), the hub extension (docs/specs/watch-capture.md) and the agent/extension token pattern.

## Problem Statement

Adarsh's job search runs in a Claude chat plus a Google Sheet: a cloud task finds roles twice a week, he approves rows in the sheet, and drafts appear days later. LinkedIn (about 80% of roles) is missing because cloud runs can't use his signed-in browser, Apollo's free API refuses lookups, approved roles wait up to four days for a draft, "Reached Out" goes stale, there is no discard, and he checks too many places.

## Solution

The hub becomes the one place for the pipeline; the sheet is imported and retired.

- **/jobs tabs:** Inbox, Pipeline, Companies, Runs (the existing paste bar and saved list stay on Pipeline).
  - **Inbox:** only new high-fit roles (any source, LinkedIn included), each with company, role, source, fit note and JD toggle. Yes approves it into the pipeline; No discards it (kept, hidden, never re-added).
  - **Pipeline:** approved roles by stage: People needed → Ready to draft → Drafted → Reached out → Replied / Closed. Each role shows its contacts and, once drafted, a link to each Gmail draft next to the JD. "Send now" queues one draft to send at once.
  - **Companies:** every company seen from every source, filterable by source and YC; each with its contacts (add 2–5 by name or LinkedIn URL) and its roles.
  - **Runs:** buttons Find jobs, Find people, Draft all, Run all; a list of runs with status, timing and a short log.
- **Runs happen on the laptop:** a button writes a `run_requests` row. The local hub worker (Task Scheduler, every minute) picks it up and runs `claude -p --chrome` with the step's prompt, using the real Chrome logins (LinkedIn, Apollo web); agent-reach is the LinkedIn fallback. Steps run separately, Sonnet for research and runs, Haiku for basic steps.
- **Fallback schedule:** Find jobs runs Tue and Thu at 6:30 and Wed and Fri at 9:00 IST (laptop on), skipped if a manual Find ran in the last 2 days.
- **12am action sync (cloud):** a Claude cloud routine, only when there is queued work, drafts leftovers (Gmail drafts only, never sends) and syncs sent/replied status through the agent API.
- **Drafting:** Sonnet researches each contact and writes a structured brief (product hook, 2–3 resume points matched to the JD, one question); Haiku turns it into the draft with the founder or HR outreach skill. The resume uploaded in the hub is attached. The first 5 Haiku drafts are compared with Sonnet; if worse, drafting switches back to Sonnet (a setting).
- **Caps:** Apollo at most 20 reveals per run (LinkedIn People first to pick the person, Apollo only for the email); about 5 pages per search; JD opened only after the title filter.
- **Save job:** the hub extension gets a "Save job" button on LinkedIn job pages and in the side panel for any page; it sends the JD text to the hub as an Inbox role.
- **Import:** `pnpm jobs:import <csv…>` imports the sheet's tabs (CSV exports) into companies, roles, contacts and drafts, mapping common headers; it prints what it would do with `--dry-run`.

## User Stories

1. As Adarsh, I want an Inbox of only new high-fit roles with Yes/No, so that triage takes minutes.
2. As Adarsh, I want No to discard a role for good, so that it never comes back.
3. As Adarsh, I want approved roles to move through clear stages, so that nothing goes stale unnoticed.
4. As Adarsh, I want to add 2–5 people per company by name or LinkedIn URL, so that lookups stay scoped to the right company.
5. As Adarsh, I want Find jobs, Find people, Draft all and Run all buttons, so that I control when my usage is spent.
6. As Adarsh, I want runs to use my signed-in Chrome on the laptop, so that LinkedIn and Apollo work.
7. As Adarsh, I want each run's status and log in the hub, so that I can see what happened.
8. As Adarsh, I want a fallback Find on a schedule that skips if I ran it recently, so that the inbox fills even when I forget.
9. As Adarsh, I want each draft linked to its Gmail draft beside the JD, so that I review and send from Gmail.
10. As Adarsh, I want Send now for one draft, so that an urgent one goes out at once.
11. As Adarsh, I want my resume uploaded once and attached to every draft, so that I never attach it by hand.
12. As Adarsh, I want Apollo capped at 20 reveals a run, so that my free credits last.
13. As Adarsh, I want a Companies tab across every source, filterable by source and YC, so that I can browse by company.
14. As Adarsh, I want a Save job button on LinkedIn and any job page, so that roles I find myself land in the Inbox.
15. As Adarsh, I want the old sheet imported, so that I can stop using it.
16. As Adarsh, I want the nightly sync to only draft, never send, so that nothing goes out without me.

## Implementation Decisions

**Schema (one migration)**
- `companies`: `id`, `name`, `name_key` (lowercased, unique), `domain`, `sources text[]`, `yc boolean`, `yc_batch`, `size`, `linkedin_url`, `notes`, `created_at`.
- `job_postings` gains: `company_id` (FK), `source` (`linkedin`, `yc`, `wellfound`, `greenhouse`, `ashby`, `lever`, `cutshort`, `weekday`, `foundit`, `manual`, `extension`, `import`), `fit` (`high`|`medium`|`low`), `fit_note`, `jd_text`, `triage` (`new`|`yes`|`no`, default `yes` for existing rows), `stage` (`people`|`ready`|`drafted`|`reached-out`|`replied`|`closed`), `found_at`. Existing `status` stays for the old list.
- `contacts`: `id`, `company_id`, `name`, `title`, `linkedin_url`, `email`, `email_source` (`apollo`|`manual`|`import`), `notes`, `created_at`; unique (company_id, linkedin_url) and (company_id, email).
- `drafts`: `id`, `job_id`, `contact_id`, `subject`, `body`, `brief jsonb`, `model`, `gmail_draft_id`, `gmail_url`, `status` (`drafted`|`send-queued`|`sent`|`failed`), `sent_at`, `created_at`.
- `run_requests`: `id`, `kind` (`find-jobs`|`find-people`|`draft-all`|`run-all`|`send-now`|`nudge`), `payload jsonb`, `status` (`queued`|`running`|`done`|`failed`|`skipped`), `trigger` (`manual`|`schedule`|`cloud`), `log text`, `created_at`, `started_at`, `finished_at`.
- `hub_settings` (key/value jsonb): `resume_path`, `draft_model`, `apollo_cap`.
- `agent_tokens`: like `extension_tokens` plus `scopes text[]` (`jobs`, `cold-email`, `brief`).
- RLS owner-only; `hub_worker` gets select/insert/update on these (no delete).

**Local runner (`tools/src/runner.ts`)**
- `pnpm runner tick`: claims the oldest queued run (row lock), runs its steps, records log and status. `pnpm runner schedule`: inserts a scheduled find-jobs unless a manual one ran in the last 2 days. Task Scheduler: `tick` every minute, `schedule` at the four slots (install script extended).
- Each step calls `claude -p --chrome --model <sonnet|haiku> --output-format json` with a prompt from `docs/routines/jobs/<step>.md` plus JSON context, and expects JSON back, which the runner validates (pure `parseStepResult`) and writes through the hub_worker connection. The model never writes to the database itself.
- Pure helpers (tested): `fitFilter(role)` (APM / founder's office / analyst, 0–2 yrs, India, ≤1000 staff, ≤5 days old), `dedupeKey(company, role)`, `shouldSchedule(runs, now)`, `apolloBudget(used, cap)`, `nextStage(job, contacts, drafts)`, `csvRowsToImport(headers, rows)`.

**Agent API (`/api/agent/*`, bearer agent token with scopes)**
- `GET /api/agent/queue` (queued runs and send-queued drafts), `POST /api/agent/runs/:id` (status/log), `POST /api/agent/drafts` (record or update), `POST /api/agent/jobs` (upsert found roles). Used by the 12am cloud routine; the local runner uses the database directly.

**UI**
- /jobs tabs as above; Inbox Yes/No are server actions; contacts form accepts a name or LinkedIn URL; Runs buttons insert `run_requests`; resume upload (PDF, private bucket) in a small settings sheet on /jobs.
- Extension: `/api/ext/jobs` (extension token) saves `{url, title, company, jd_text}` as `triage = 'new'`, `source = 'extension'`, `fit = 'high'` (you chose it); a LinkedIn content script adds the button.

**Routines and prompts**
- `docs/routines/jobs/find-jobs.md`, `find-people.md`, `draft.md` (Sonnet brief → Haiku draft with the founder/HR skill), `send-now.md`, and `docs/routines/action-sync.md` (12am cloud, only when queued).

## Testing Decisions

- Vitest on the pure helpers above, the agent token scope check, and the importer's header mapping against a fixture CSV.
- By hand: import the sheet (`--dry-run` first), press Find jobs with the laptop on and watch the run finish, approve a role, add a contact, Draft all, open the Gmail draft from the hub.

## Out of Scope

- Sending email automatically (only Send now, on request).
- Paid Apollo, other job boards beyond what the prompts search.
- Calendar (later improvement in the brief).

## Further Notes

- The connected Google Drive (adarshbharathwaj13) only has "APM Role Apply + Cold Email" (tabs Sheet1, Cold Emails), not the four-tab Claude Sheet; the importer takes CSV exports so either works.
- Measure the first real run against the 5-hour window and weekly cap, then set caps (`hub_settings`).

## Progress

- [x] **A. Schema, importer, agent tokens**: migration, `pnpm jobs:import` + tests, agent token helpers + `/api/agent/*` + tests (resume upload moved to B, with the agent token sheet).
- [x] **B. /jobs tabs**: Inbox (Yes/No), Pipeline stages with contacts and drafts, Companies (filters, contacts form), Runs (buttons, list).
- [x] **C. Local runner**: `pnpm runner tick|schedule`, pure helpers + tests, step prompts, Task Scheduler entries.
- [ ] **D. Save job + cloud sync**: extension Save job (LinkedIn button + panel), `/api/ext/jobs`, `docs/routines/action-sync.md`.
