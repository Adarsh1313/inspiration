"""Free LinkedIn/Naukri trial via python-jobspy (no proxies). Prints JSON rows to stdout; exits 3 when jobspy is missing.
pip install python-jobspy   (optional; the hub skips this source with a log line when it is not installed)"""
import json, sys

try:
    from jobspy import scrape_jobs
except ImportError:
    sys.exit(3)

queries = sys.argv[1:] or ["associate product manager", "product analyst", "founder's office"]
out = []
for q in queries:
    try:
        df = scrape_jobs(site_name=["linkedin", "naukri"], search_term=q, location="India", results_wanted=25, hours_old=24 * 7, country_indeed="India", linkedin_fetch_description=False)
    except Exception as e:  # one failing board must not stop the run
        print(f"jobspy error for {q!r}: {e}", file=sys.stderr)
        continue
    for r in df.to_dict("records"):
        out.append({k: (None if str(v) in ("nan", "NaT", "None") else str(v)) for k, v in r.items() if k in ("site", "id", "title", "company", "job_url", "location", "date_posted", "description", "is_remote", "min_amount")})
print(json.dumps(out))
