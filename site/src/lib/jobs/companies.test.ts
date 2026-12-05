import { describe, expect, it } from "vitest";
import { bookRows, filterBook, friendList } from "./companies";

const companies = [
  { id: "1", name: "Kapture CX", domain: "kapture.cx", site: null, jobs_url: null, yc: false, sources: ["linkedin"] },
  { id: "2", name: "Increff", domain: null, site: null, jobs_url: null, yc: false, sources: ["greenhouse"] },
  { id: "3", name: "Nuclei", domain: null, site: null, jobs_url: null, yc: true, sources: ["yc"] },
];
const people = [
  { id: "p1", company_id: "1", name: "Priya", title: "Head of Product", email: "priya@kapture.cx", linkedin_url: null, reached_out: false },
  { id: "p2", company_id: "2", name: "Ravi", title: null, email: null, linkedin_url: null, reached_out: false },
];
const mail = [
  { company: null, recipient: "priya@kapture.cx", sent_at: "2026-12-03T00:00:00Z", replied: true },
  { company: "Increff", recipient: "x@increff.com", sent_at: "2026-12-01T00:00:00Z", replied: false },
];

describe("companies book", () => {
  const rows = bookRows(companies, people, mail);
  it("finds the last contact by contact email or company name", () => {
    expect(rows[0].lastLabel).toMatch(/^replied 3 Dec/);
    expect(rows[1].lastLabel).toMatch(/^emailed 1 Dec/);
    expect(rows[2].lastLabel).toBe("never");
  });
  it("defaults to companies with people, newest contact first", () => {
    expect(filterBook(rows, { q: "", mode: "contacts" }).map((r) => r.name)).toEqual(["Kapture CX", "Increff"]);
    expect(filterBook(rows, { q: "", mode: "emailed" })).toHaveLength(2);
    expect(filterBook(rows, { q: "", mode: "all" })).toHaveLength(3);
  });
  it("searches company, person, email and domain", () => {
    expect(filterBook(rows, { q: "priya", mode: "all" }).map((r) => r.name)).toEqual(["Kapture CX"]);
    expect(filterBook(rows, { q: "nucl", mode: "all" }).map((r) => r.name)).toEqual(["Nuclei"]);
    expect(filterBook(rows, { q: "", mode: "all", source: "yc" }).map((r) => r.name)).toEqual(["Nuclei"]);
  });
  it("writes a friend list without emails", () => {
    const text = friendList(rows);
    expect(text).toBe("Kapture CX: Priya (Head of Product)\nIncreff: Ravi");
    expect(text).not.toContain("@");
  });
});
