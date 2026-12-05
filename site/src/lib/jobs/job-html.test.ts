import { describe, expect, it } from "vitest";
import { htmlToText, jobFromHtml, sourceOfUrl } from "./job-html";

const ld = (o: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head><body></body></html>`;

describe("jobFromHtml", () => {
  it("reads a JSON-LD JobPosting", () => {
    const j = jobFromHtml(
      ld({
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: "Associate Product Manager",
        hiringOrganization: { "@type": "Organization", name: "Increff" },
        description: "<p>Own the roadmap.</p><ul><li>1-2 years of experience</li></ul>",
        datePosted: "2026-12-03T08:00:00Z",
        experienceRequirements: { "@type": "OccupationalExperienceRequirements", monthsOfExperience: 24 },
        jobLocation: { address: { addressLocality: "Bengaluru", addressCountry: "IN" } },
      }),
    );
    expect(j).toMatchObject({ role: "Associate Product Manager", company: "Increff", years_text: "2 years", posted_on: "2026-12-03", location: "Bengaluru, IN" });
    expect(j?.jd_text).toContain("- 1-2 years of experience");
  });
  it("finds the posting inside @graph", () => {
    const j = jobFromHtml(ld({ "@graph": [{ "@type": "WebSite" }, { "@type": "JobPosting", title: "Founder's Office", hiringOrganization: "Nuclei" }] }));
    expect(j).toMatchObject({ role: "Founder's Office", company: "Nuclei" });
  });
  it("falls back to the og:title", () => {
    const html = `<head><meta property="og:title" content="Product Analyst at SmartQ | LinkedIn"><meta property="og:description" content="Join us"></head>`;
    expect(jobFromHtml(html)).toMatchObject({ role: "Product Analyst", company: "SmartQ", jd_text: "Join us" });
  });
  it("returns null for a page with no job", () => {
    expect(jobFromHtml("<html><title>Home</title></html>")).toBeNull();
    expect(jobFromHtml(`<script type="application/ld+json">{broken</script>`)).toBeNull();
  });
});

describe("htmlToText", () => {
  it("keeps paragraphs and bullets", () => {
    expect(htmlToText("<p>Hi &amp; bye</p><ul><li>One</li><li>Two</li></ul>")).toBe("Hi & bye\n\n- One\n- Two");
  });
});

describe("sourceOfUrl", () => {
  it("names the board by host", () => {
    expect(sourceOfUrl("https://www.linkedin.com/jobs/view/1")).toBe("linkedin");
    expect(sourceOfUrl("https://wellfound.com/jobs/1")).toBe("wellfound");
    expect(sourceOfUrl("https://boards.greenhouse.io/x/jobs/1")).toBe("greenhouse");
    expect(sourceOfUrl("https://example.com/careers")).toBe("manual");
    expect(sourceOfUrl("nonsense")).toBe("manual");
  });
});
