# Step: find jobs (Sonnet, laptop, Chrome signed in)

Find new roles for Adarsh and return them as JSON. You only read; you never apply, message or sign up for anything.

**Fit filter (all must hold):** APM, Associate PM, Product Manager (junior), Founder's Office or Product/Business Analyst; 0–2 years of experience asked (or "freshers"/"early career"); India (on-site or remote-India); company of at most 1000 staff; posted at most 5 days ago.

**Where to look, in this order:** LinkedIn Jobs (signed in, in Chrome; fall back to `agent-reach linkedin jobs` if Chrome can't), the YC jobs board (India), Wellfound, Weekday, Cutshort, foundit, and ATS boards via search (`site:jobs.lever.co`, `site:boards.greenhouse.io`, `site:jobs.ashbyhq.com` with the role titles and "India").

**Token savers:** read pages as text, not screenshots. At most about 5 result pages per search. Filter by title and snippet first; open a JD only for roles that pass the title filter. Skip anything whose key (`role:<company>::<role>`, lowercased, punctuation stripped) is in `known_keys`.

**Return** only high-fit roles:

```json
{ "roles": [ { "company": "SuperKalam (YC W23)", "role": "Founding Product Manager", "url": "https://…", "source": "linkedin", "fit": "high", "fit_note": "0–2 yrs, PostHog + SQL, on-site Bengaluru", "jd_text": "…plain text of the JD…", "yc": true } ] }
```

`source` is one of linkedin, yc, wellfound, weekday, cutshort, foundit, greenhouse, ashby, lever, web.
