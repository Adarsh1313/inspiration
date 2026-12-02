-- Jobs A: years of experience asked, read from the JD by the find-jobs run (e.g. "0-2", "1-3", "fresher").
alter table public.job_postings add column if not exists years_asked text;
