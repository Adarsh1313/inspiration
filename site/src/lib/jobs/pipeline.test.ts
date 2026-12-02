import { describe, expect, it } from "vitest";
import { apolloBudget, companyKey, csvRowsToImport, groupByCompany, guessPersonRole, parseRunResult, nextStage, parseCsv, parseFoundRoles, roleKey, shouldSchedule, ycBatch } from "./pipeline";

describe("keys", () => {
  it("companyKey drops case, punctuation and legal suffixes", () => {
    expect(companyKey("Jar Pvt. Ltd")).toBe("jar");
    expect(companyKey("SuperKalam (YC W23)")).toBe("superkalam");
    expect(companyKey("Binocs.co")).toBe("binocs co");
  });
  it("ycBatch and roleKey", () => {
    expect(ycBatch("SuperKalam (YC W23)")).toBe("W23");
    expect(ycBatch("Jar")).toBeNull();
    expect(roleKey("Jar Ltd", "Associate Product Manager - Nek")).toBe("jar::associate product manager nek");
  });
});

describe("nextStage", () => {
  it("moves from people to ready to drafted to reached out", () => {
    expect(nextStage("people", [], [])).toBe("people");
    expect(nextStage("people", [{ email: "a@b.co" }], [])).toBe("ready");
    expect(nextStage("ready", [{ email: "a@b.co" }], [{ status: "drafted" }])).toBe("drafted");
    expect(nextStage("drafted", [], [{ status: "sent" }])).toBe("reached-out");
    expect(nextStage("replied", [], [])).toBe("replied");
  });
});

describe("shouldSchedule", () => {
  const now = new Date("2026-12-03T03:30:00Z");
  it("skips when a manual Find ran in the last 2 days", () => {
    expect(shouldSchedule([{ kind: "find-jobs", trigger: "manual", status: "done", created_at: "2026-12-02T10:00:00Z" }], now)).toBe(false);
    expect(shouldSchedule([{ kind: "find-jobs", trigger: "manual", status: "done", created_at: "2026-11-30T10:00:00Z" }], now)).toBe(true);
    expect(shouldSchedule([{ kind: "find-jobs", trigger: "schedule", status: "done", created_at: "2026-12-02T10:00:00Z" }], now)).toBe(true);
    expect(shouldSchedule([{ kind: "find-jobs", trigger: "manual", status: "failed", created_at: "2026-12-02T10:00:00Z" }], now)).toBe(true);
  });
  it("apolloBudget never goes negative", () => {
    expect(apolloBudget(5)).toBe(15);
    expect(apolloBudget(25)).toBe(0);
  });
});

describe("CSV import", () => {
  const csv = `Date,Serial Number,Company Name,Role,Role Link,Apollo Contact 1,Apollo Contact 2,Apollo Contact 3
"September 7, 2026",1,BiteSpeed,AI Product Manager,,talent@bitespeed.co,nikita@bitespeed.co,
"September 7, 2026",3,Jar,"APM, Nek",,[merged] misbah@changejar.in,,
,,,,,,,
`;
  it("parses quoted fields and maps headers", () => {
    const table = parseCsv(csv);
    expect(table[2][3]).toBe("APM, Nek");
    const rows = csvRowsToImport(table);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ company: "BiteSpeed", role: "AI Product Manager", date: "September 7, 2026", emails: ["talent@bitespeed.co", "nikita@bitespeed.co"] });
    expect(rows[1].emails).toEqual([]); // [merged] cells are skipped
  });
  it("reads the Cold Emails tab's fit, subject and draft", () => {
    const t = parseCsv('Date,Company Name,Role,Role Link,Fit (Claude assessment),Subject line,Draft cold email\nOct 2,Swym,PM,https://x.y/1,Stretch,Adoption PM role,"Hi [Name],\nThanks"\n');
    expect(csvRowsToImport(t, { reachedOut: true })[0]).toMatchObject({ fitNote: "Stretch", subject: "Adoption PM role", draft: "Hi [Name],\nThanks", url: "https://x.y/1", reachedOut: true });
  });
});

describe("parseFoundRoles", () => {
  it("keeps only well-formed roles", () => {
    const out = parseFoundRoles({ roles: [
      { company: "A", role: "APM", url: "https://a.co/j", fit: "high", source: "linkedin", fit_note: "0-2 yrs" },
      { company: "B", role: "PM", url: "javascript:alert(1)", fit: "high" },
      { company: "C", role: "PM", url: "https://c.co", fit: "great" },
    ] });
    expect(out.map((r) => r.company)).toEqual(["A"]);
  });
});

describe("people roles", () => {
  it("guesses from titles", () => {
    expect(guessPersonRole("Co-founder & CEO")).toBe("founder");
    expect(guessPersonRole("Talent Acquisition Lead")).toBe("hr");
    expect(guessPersonRole("Head of Product")).toBe("pm");
    expect(guessPersonRole("Engineer")).toBe("other");
    expect(guessPersonRole(null)).toBe("other");
  });
  it("groups roles by company", () => {
    const g = groupByCompany([
      { company_id: "a", company: "A", n: 1 },
      { company_id: "b", company: "B", n: 2 },
      { company_id: "a", company: "A", n: 3 },
    ]);
    expect(g.map((x) => [x.company, x.items.length])).toEqual([["A", 2], ["B", 1]]);
  });
});

describe("parseRunResult", () => {
  it("keeps good rows and drops bad ones", () => {
    const r = parseRunResult({ found: [{ company: "A", role: "APM", id: "1" }, { nope: 1 }], coverage: [{ source: "linkedin", seen: 40, passed: 1 }, {}], inbox_adds: 2, cost_usd: 0.4 });
    expect(r?.found).toHaveLength(1);
    expect(r?.coverage).toEqual([{ source: "linkedin", seen: 40, opened: 0, passed: 1, note: "" }]);
    expect(r?.inbox_adds).toBe(2);
  });
  it("returns null for nothing", () => expect(parseRunResult(null)).toBeNull());
});
