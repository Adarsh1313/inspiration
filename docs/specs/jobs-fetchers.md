# Spec: Jobs fetchers (deterministic, free)

Status: in progress
Source: docs/research/jobs-pipeline-sources.md (tested endpoints, per-source table, experiment plan), the user's decisions. Feeds the To review page in docs/specs/jobs-redesign.md.

## Problem Statement

Find jobs asks Claude to browse, which is slow, costly on Pro and returns almost nothing. LinkedIn, Wellfound, Naukri and others block bare HTTP, so most of what the bot sees is lost without a trace.

## Solution

Code fetches, dedupes and applies rules. The LLM (Haiku) only reads survivors' JDs for experience and nothing else. Runs on the laptop runner as a new run kind `fetch-jobs` (also the scheduled one), with no paid tools or proxies.

- **Sources, free only**
  - Greenhouse (`boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true`), Lever (`api.lever.co/v0/postings/{slug}?mode=json`), Ashby (`api.ashbyhq.com/posting-api/job-board/{slug}`): real date fields, JD text.
  - YC jobs: `ycombinator.com/jobs/role/{role}` pages, jobs in the `data-page` JSON (`props.jobPostings`), `minExperience` as the board's own field, first-seen date.
  - Company slugs: `yc-oss.github.io/api/companies/hiring.json` for names, sizes (`team_size`) and websites; slug candidates probed against the three ATS APIs; a `slugs.json` cache `{ats, slug, last_ok}` in `tools/.cache/`.
  - JobSpy (LinkedIn, Naukri) as a trial: a small Python script, no proxies; skipped with a clear log line if Python or the package is missing.
  - Cutshort as a trial: parse `__NEXT_DATA__`; kept only if it yields a date and an experience range, otherwise logged as "no date/experience" and left out of results.
  - Wellfound, foundit, Instahyre, Weekday: manual capture only (Alt+J). Hirist is dropped.
- **Rules (code)**: posted in the last 7 days (the ATS date; first-seen for YC), India or remote-India, title include and exclude regexes, company size ≤ 1000 when known (unknown kept and flagged), dedupe on `(ats, slug, id)` then on the company+role key already used by `addFoundRole`.
- **Experience**: the same resolver as the site (`resolveExperience`): board field, then JD regex, then Haiku (min years + quote, only when the first two find nothing), then title words. Roles that look senior are stored as `exp_bucket = senior` (hidden in To review, counted).
- **Unchecked links**: any link a source returned without a usable JD or date (and anything JobSpy found but could not open) goes to `unchecked_links` with title, company, link, source and reason.
- **Per-source funnel per run**: `source_runs` rows `{run_id, source, seen, opened, blocked, has_date, has_experience, passed, shortlisted, status_note}` and a one-line log; shown in the Jobs settings drawer ("sources: last runs, kept / seen").

## User Stories

1. As Adarsh, I want jobs fetched without Claude browsing, so runs are fast and cheap on Pro.
2. As Adarsh, I want every posting dated, so "posted in the last 7 days" is a fact.
3. As Adarsh, I want blocked links kept, not lost.
4. As Adarsh, I want to see per source how many were seen, opened, blocked and passed, so I can drop sources that do not pay.
5. As Adarsh, I want no paid tools.

## Implementation Decisions

- New code in `tools/src/jobs-fetch/`: `ats.ts` (normalise Greenhouse/Lever/Ashby JSON to one `RawJob`), `yc.ts` (`parseYcPage`), `companies.ts` (yc-oss + slug probe + cache), `rules.ts` (window, location, title, size, dedupe), `haiku.ts` (JD experience via `claude -p --model haiku`, only when needed), `jobspy.ts` + `tools/scripts/jobspy_fetch.py`, `cutshort.ts`, `run.ts` (orchestrates, writes `job_postings`, `unchecked_links`, `source_runs`). Pure parts are tested with fixtures in `tools/fixtures/jobs/`.
- Shared pure code lives in `site/src/lib/jobs/` (experience, pipeline) and is imported by the runner as `runner.ts` already does.
- Migration 0031: `source_runs` table, run kind `fetch-jobs`. `schedule` queues `fetch-jobs`; the old `find-jobs` (Claude in Chrome, LinkedIn) stays as a manual button.
- Network behaviour: polite concurrency (6), 10 s timeout, one retry, a User-Agent that names the hub generically.
- Haiku is the only model call, one batch per run, cap 40 JDs.

## Testing Decisions

- Vitest on fixtures: Greenhouse, Lever, Ashby normalisation, YC `data-page` parsing, rules (window, location, title, size), dedupe, unchecked-link routing, `source_runs` shape. A live smoke run (`pnpm jobs:fetch --dry-run --limit 3`) is checked by hand and its numbers recorded in the commit message.

## Out of Scope

- Proxies, paid scrapers, logging in to boards, Hirist.
- Auto-apply.

## Progress

- [ ] **A. ATS + YC fetchers, rules, dedupe** (pure, fixtures, tests) and the `source_runs` + `fetch-jobs` migration.
- [ ] **B. Orchestrator + runner kind** (writes roles, unchecked links, source runs; Haiku experience fallback; `pnpm jobs:fetch`).
- [ ] **C. Trials**: JobSpy script, Cutshort parser, manual-capture note.
- [ ] **D. Drawer sources panel** (kept / seen per source from `source_runs`).
