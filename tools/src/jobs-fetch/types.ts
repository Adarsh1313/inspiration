export type RawJob = {
  source: string; // greenhouse | lever | ashby | yc | linkedin | naukri | cutshort
  ats_id: string; // unique within (source, slug)
  slug: string;
  company: string;
  title: string;
  url: string;
  posted_on: string | null; // YYYY-MM-DD from the board, or null
  location: string;
  remote: boolean | null;
  jd_text: string;
  board_years: string | null; // the board's own experience field, e.g. "0-2 Yrs"
  company_size: number | null;
  yc: boolean;
};
