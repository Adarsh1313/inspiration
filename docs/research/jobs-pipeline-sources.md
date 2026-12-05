# Jobs pipeline: deterministic sources, repos, scoring, experiments

Researched 2026-12-05. "Tested" = I ran a plain unauthenticated GET from this machine today. Everything else is from docs/search and marked as such.

## 1. TL;DR

- Stop asking an LLM to browse. Stage 1 is plain code: HTTP fetch of public JSON from ATS APIs (Greenhouse, Lever, Ashby), YC's server-rendered job pages, and one or two aggregator scrapes. The LLM only sees deduped, rule-filtered candidates, and only for scoring and reasons.
- Biggest recall win for startups under 1000 staff: a company-slug list per ATS (from yc-oss + ats-scrapers dataset + your own seed). Then poll every board's public JSON daily. Date fields are real (`first_published`, `createdAt`, `publishedAt`), so the 5-day window is computed, never "unverified".
- LinkedIn guest endpoint returned a JS bot-challenge page on my first request (tested). Treat LinkedIn as best-effort via JobSpy with proxy, or drop. Wellfound (303 to login), foundit and Instahyre (403) and Naukri API (406 recaptcha) are blocked for bare HTTP: manual-capture-only or drop.
- Drop-in starting point: `ats-scrapers` (MIT, one Job model, public dataset) for ATS and `JobSpy` for LinkedIn/Naukri/Indeed. Steal the scoring/tracking ideas from `career-ops` (86k stars, 1-5 fit score).
- Log per-source funnel metrics every run (fetched, in-window, deduped, rules-pass, LLM score>=X, user-accepted) so each experiment is a number.

## 2. Per-source table

| Source | Method | Endpoint / URL pattern | Date field | Experience field | Auth | Risk | Recommendation |
|---|---|---|---|---|---|---|---|
| Greenhouse | Public JSON (tested 200) | `https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true` (single job: `/jobs/{id}`) | `first_published`, `updated_at` (both in list response, tested) | None. Parse JD text ("2-4 years") | None | Low. Official public Job Board API | API. Core source |
| Lever | Public JSON (tested 200) | `https://api.lever.co/v0/postings/{company}?mode=json` (supports `skip`, `limit`, `team`, `location`) | `createdAt` (epoch ms) | None; `categories` has team/location/commitment only | None | Low | API. Core source |
| Ashby | Public JSON (tested 200) | `https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=true` | `publishedAt` | None; `descriptionPlain` for regex | None | Low | API. Core source |
| YC Work at a Startup | Two routes. (a) `ycombinator.com/jobs/role/product-manager` is server-rendered; jobs sit in the `data-page` Inertia JSON, `props.jobPostings` (tested: 41 jobs, 200). (b) `workatastartup.com/jobs` returns 406 with reCAPTCHA | (a) parse `data-page` attr. Companies: `https://yc-oss.github.io/api/companies/hiring.json` (tested: 1480 hiring cos) | No posted date in the listing object. Use first-seen date in your DB | `minExperience` ("3+ years") (tested) | None for (a) | Low-medium. HTML scrape, structure may change; (b) is anti-bot | Keep (a) via fetch + JSON parse. Drop (b). Use yc-oss to seed ATS slugs and company size (`team_size`) |
| LinkedIn Jobs | Guest endpoint `linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=&location=India&geoId=102713980&f_TPR=r604800&f_E=2&start=0` (+ `/jobs-guest/jobs/api/jobPosting/{id}` for detail) | as left | `<time datetime>` on each card; `f_TPR=r86400` = last 24h | `f_E` filter: 1 intern, 2 entry, 3 associate, 4 mid-senior (commonly cited, not verified here) | None, but my request got a JS challenge page (tested) | High: ToS prohibits scraping; 429s and authwall reported; ~1000 results cap/query | JobSpy with proxy as optional low-priority source, or manual-capture-only. Do not make it a dependency |
| Wellfound | Bare GET redirects (303) to login-gated page; DataDome-style protection reported | `wellfound.com/role/l/associate-product-manager/india` | n/a | n/a | Login/anti-bot | High, ToS | Manual-capture-only (you open, extension saves). Better: reach the same startups via ATS APIs |
| Weekday | `weekday.works` 302 to app; candidate-side matching platform, no public listings | n/a | n/a | n/a | Signup | n/a | Drop from automation; manual check weekly |
| Cutshort | `cutshort.io/jobs` returns 200, Next.js (`__NEXT_DATA__` + 3 ld+json blocks, tested). I did not find per-job `datePosted` in the list page | `cutshort.io/jobs` | unverified; check job detail ld+json `datePosted` | ld+json may carry `experienceRequirements` (unverified) | None for list | Medium | Experiment: parse `__NEXT_DATA__` for APM/BA roles. Keep only if date+experience present |
| foundit | 403 to bare GET (tested) | `foundit.in/search/...` | n/a | n/a | Anti-bot | Medium-high | Drop (or manual) |
| Instahyre | 403 (tested); login-centric | n/a | n/a | n/a | Login | High | Drop |
| Naukri | Internal API `naukri.com/jobapi/v3/search` returns 406 recaptcha without browser fingerprint (tested). JobSpy has a Naukri scraper (per its README) | JobSpy `site_name=["naukri"]` | `hours_old`-style filter via JobSpy | Naukri cards show "0-2 Yrs"; JobSpy exposes it in job data (verify) | None via JobSpy | Medium; breaks often | Experiment via JobSpy only; India's biggest volume, worth one trial |
| Hirist | `hirist.tech/search/...` 301 (follow); tech-skewed, few PM roles | n/a | n/a | n/a | n/a | Low value | Drop (tech roles) |
| Indeed | 403 bare (tested) | JobSpy handles it | yes | no | none via JobSpy | Medium | Optional via JobSpy, India coverage via `country_indeed="India"` |
| Open web / site: search | LLM or search API with `site:boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com` | n/a | rarely | rarely | n/a | Low | Replace with direct ATS APIs. Use search only for slug discovery |
| Company career pages (extra) | Workday/SmartRecruiters/etc. via `ats-scrapers` | per scraper | yes | varies | None | Low | Add later if slug list is thin |

## 3. Open-source repos to borrow from

Stars/last push from `gh api` on 2026-12-05.

| Repo | Link | Stars / last push | Steal |
|---|---|---|---|
| career-ops-hq/career-ops | https://github.com/career-ops-hq/career-ops | 86.5k / 2026-12-05 | Score each job 1-5 vs your CV with written reasons; "still open?" check; tracker; human presses Submit. Structure of evaluation prompt and report |
| speedyapply/JobSpy | https://github.com/speedyapply/JobSpy | 4.9k / 2026-11-20 | One call over LinkedIn, Indeed, Naukri, Glassdoor, Google; `hours_old`, `proxies`, `linkedin_fetch_description`, `job_level`-style fields; unified DataFrame schema. Naukri + LinkedIn India in one place |
| kalil0321/ats-scrapers (Stapply) | https://github.com/kalil0321/ats-scrapers | 223 / 2026-12-04 | `pip install ats-scrapers`; single `Job` schema (docs/JOB_SCHEMA.md); `get_scraper_for_url`; free CC0 dataset at `storage.stapply.ai/jobs/v1/manifest.json` and data.stapply.ai: skip building your own crawler |
| Riley-Dorrington/job-board-aggregator | https://github.com/Riley-Dorrington/job-board-aggregator | 189 / 2026-12-04 | ETL layout: multithreaded fetch per ATS, daily GitHub Actions refresh, 20k-company list as slug seed |
| yc-oss/api | https://github.com/yc-oss/api | 272 / 2026-12-05 | Static JSON of YC companies (`all.json` 6415, `hiring.json` 1480; fields `team_size`, `isHiring`, `regions`, `batch`, `website`). Company-size filter and slug seed. Rebuilt regularly |
| lyt3ral/job-scraper-ts | https://github.com/lyt3ral/job-scraper-ts | tiny (0) / 2026-04 | Pattern only: ATS fetch, AI analysis, Telegram notify |
| Wellfound/Naukri one-off scrapers (2scraper, Hyperion101010) | n/a | single digits | Not worth borrowing; stale or thin |

Not found by `gh search`: a mature open-source "ATS slug discovery" tool. Practical discovery recipe: (1) yc-oss hiring list, `website` -> probe `boards-api.greenhouse.io/v1/boards/{slug}`, `api.lever.co/v0/postings/{slug}`, `api.ashbyhq.com/posting-api/job-board/{slug}` with slug candidates from company name/domain; (2) ats-scrapers dataset companies filtered to India locations; (3) Search `site:jobs.ashbyhq.com "India"` occasionally to add slugs; (4) keep a `slugs.json` with `{ats, slug, last_ok, hit_rate}`.

## 4. Scoring, dedupe, metrics

Pipeline: fetch (cheap, wide) -> normalize to one schema -> dedupe -> hard rules -> LLM score -> store -> notify.

Hard rules (code, free, run before LLM):
- Posted within window using the ATS date (Greenhouse `first_published`, Lever `createdAt`, Ashby `publishedAt`). If no date (YC), use first-seen date in DB; never drop for "unverified".
- Location: India or remote-India (string + `workplaceType`).
- Title include/exclude regex: include `associate product|apm|product (manager|analyst)|business analyst|founder'?s? office|chief of staff|strategy|growth analyst`; exclude `senior|sr\.|lead|head|director|vp|principal|staff|intern(?!ship)` unless score says otherwise.
- Years asked: regex JD for `(\d+)\s*[-to–]+\s*(\d+)\s*\+?\s*years` and `(\d+)\+?\s*years`; keep if min <= 2 (or none stated). Structured: YC `minExperience`, Naukri "0-2 Yrs", LinkedIn `f_E`.
- Company size: YC `team_size`, LinkedIn company page size band if available; unknown = keep, flag "size unknown".

LLM stage (Sonnet, only survivors, JD text + your profile): return JSON `{score 1-5, years_asked, title_fit, size_guess, red_flags[], reasons[2-3], apply_priority}`. Keep the score rubric fixed and versioned (`rubric_v1`) so runs are comparable. Optional: score by weighted formula in code from LLM-extracted fields (years 0-2 = +, title exact APM/Founder's Office = +, size <200 = +) so the LLM only extracts, code decides. Easier to debug than a free-form score.

Dedupe keys:
- Primary: `(ats, board_slug, job_id)`; for LinkedIn `linkedin_job_id`.
- Cross-source: `sha1(normalized_company + normalized_title + normalized_city)`; same company+title across sources within 30 days = one canonical job, keep all source URLs; prefer ATS URL as canonical (has apply link and date).
- Re-post detection: same cross-source key with new id after >14 days = `reposted`, down-weight.
- Persist `first_seen_at`, `last_seen_at`, `closed_at` (missing from API on next poll). Free "still open" check.

Metrics to log per source per run (one row, table `source_runs`):
`source, run_id, started_at, http_ok, status_codes{}, latency_ms, fetched, parsed, has_date_pct, has_exp_pct, has_jd_pct, in_window, new_vs_db, dup_dropped, rules_pass, llm_scored, score>=4, shortlisted_by_user, applied, interview/reply`, plus `block_events` (429/403/challenge) and `cost_tokens`.
Derived: precision (shortlisted / score>=4), yield (score>=4 per 100 fetched), freshness (median age of rules_pass), unique contribution (jobs seen only from this source), failure rate. Per-job: store the rule that dropped it (`drop_reason`) so you can audit false negatives weekly (sample 20 drops).

## 5. Experiment plan

Hold fixed: profile, rubric_v1, window 7 days (log 3/5/7 and compare), India only.

1. ATS core (week 1). Build slug list from yc-oss hiring + ats-scrapers dataset (India). Poll Greenhouse/Lever/Ashby daily. Measure: boards reachable %, jobs/day, has_date_pct (expect ~100), rules_pass count, count of APM/BA/FO titles. Success: >=10 rules_pass/week at precision >=30%.
2. YC (week 1). Fetch role pages `product-manager`, `business-analyst`, `operations`(for founder's office), parse `data-page`. Measure: jobs per role page, share with India/remote-India, `minExperience` coverage, overlap with ATS (are YC jobs also on Ashby/Greenhouse? then dedupe).
3. JobSpy Naukri + LinkedIn (week 2). `hours_old=120`, `location="India"`, `results_wanted=50`, 4 queries (APM, Associate PM, Founder's Office, Business Analyst), 1 run/day, delay + optional proxy. Measure: block rate, has_date/has_exp, unique contribution vs ATS+YC, precision. Drop if unique contribution <10% or block rate >20%.
4. Cutshort (week 2). Parse `__NEXT_DATA__`; log whether date and experience exist in the payload. Keep only if both present.
5. Manual-capture lane (ongoing). Wellfound/foundit/Instahyre/Weekday: you browse, the Chrome extension saves URL + JD into the same table with `source=manual`. Measure the share of your eventual applications that came from it; this tells you whether automating them is worth anything.
6. LLM scoring A/B (week 2-3). Same 100 candidates scored with (a) free-form 1-5 and (b) extract-then-formula. Compare agreement with your own accept/reject labels (label 50 jobs once). Keep the one with higher precision@10.
7. Weekly review: one table of per-source funnel; kill sources failing thresholds; add sources only after a 1-week trial.

Caveats: Lever/Ashby date field semantics come from third-party docs plus my own response keys (field presence tested, exact meaning not verified against official docs). LinkedIn `f_E` code mapping is community knowledge, unverified. ToS: LinkedIn, Wellfound, Naukri, Indeed prohibit automated scraping; ATS public job-board APIs are intended for this use.
