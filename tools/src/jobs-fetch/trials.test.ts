import { describe, expect, it } from "vitest";
import { fromJobSpy, parseCutshort } from "./trials";

describe("trial sources", () => {
  it("maps JobSpy rows and keeps ones without a description", () => {
    const [a, b] = fromJobSpy([
      { site: "linkedin", id: "li-1", title: "APM", company: "Acme", job_url: "https://in.linkedin.com/jobs/view/1", location: "Bengaluru, India", date_posted: "2026-12-03", description: null, is_remote: "False" },
      { site: "naukri", id: "n-2", title: "Product Analyst", company: "B", job_url: "https://naukri.com/j/2", date_posted: null, description: "Text" },
      { title: "no url" },
    ]);
    expect(a).toMatchObject({ source: "linkedin", posted_on: "2026-12-03", jd_text: "", remote: false });
    expect(b.posted_on).toBeNull();
    expect(fromJobSpy(null)).toEqual([]);
  });
  it("cutshort yields nothing when the page has no postings", () => {
    const html = `<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"dehydratedState":null}}}</script>`;
    expect(parseCutshort(html)).toEqual({ jobs: [], note: "no date/experience in the page data; left out" });
    expect(parseCutshort("<html></html>").jobs).toEqual([]);
  });
});
