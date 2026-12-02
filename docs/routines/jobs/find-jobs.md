# Step: find jobs (Sonnet, laptop, Chrome signed in)

Find new roles for Adarsh and return them as JSON. You only read; you never apply, message or sign up for anything.

**Fit filter (all must hold):** APM, Associate PM, Product Manager (junior), Founder's Office or Product/Business Analyst; 0–2 years of experience asked (or "freshers"/"early career"); India (on-site or remote-India); company of at most 1000 staff; posted at most 5 days ago.

**Experience is the hard filter.** Read the years asked from the JD itself, not the title. 0–2 or freshers: keep. 1–3: keep, but start `fit_note` with "Stretch: asks 1–3 yrs". 3 or more: drop.

**Visit every source, every run.** A run that stops after LinkedIn is a failed run. In this order: LinkedIn Jobs (signed in, in Chrome; fall back to `agent-reach linkedin jobs` if Chrome can't), the YC jobs board (India), Wellfound, Weekday, Cutshort, foundit, and ATS boards via search (`site:jobs.lever.co`, `site:boards.greenhouse.io`, `site:jobs.ashbyhq.com` with the role titles and "India"), then open web search.

**Per-source budget:** about 3 searches per source. Move on when a source is exhausted or blocked (login wall, captcha) and say so in `coverage`.

**Token savers:** read pages as text, not screenshots. At most about 5 result pages per search. Filter by title and snippet first; open a JD only for roles that pass the title filter. Skip anything whose key (`role:<company>::<role>`, lowercased, punctuation stripped) is in `known_keys`.

**Return** only high-fit roles, plus honest coverage for all ten sources (zeros included):

```json
{
  "roles": [ { "company": "SuperKalam (YC W23)", "role": "Founding Product Manager", "url": "https://…", "source": "linkedin", "fit": "high", "years_asked": "0-2", "about": "One line on what the company does", "site": "https://company.com", "fit_note": "0–2 yrs, PostHog + SQL, on-site Bengaluru", "jd_text": "…plain text of the JD…", "yc": true } ],
  "coverage": [
    { "source": "linkedin", "searches": 3, "seen": 40, "opened": 6, "passed": 1, "note": "" },
    { "source": "wellfound", "searches": 1, "seen": 0, "opened": 0, "passed": 0, "note": "login wall" }
  ]
}
```

`source` is one of linkedin, yc, wellfound, weekday, cutshort, foundit, greenhouse, ashby, lever, web. `coverage` lists all ten. `about` is one plain line (what the company builds, for whom); `site` is the company website, not the posting.
