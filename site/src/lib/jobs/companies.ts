// Pure: the Companies lookup book (rows, search, filters, the list to copy for a friend). No I/O.
import { companyKey } from "./pipeline";

export type BookCompany = { id: string; name: string; domain: string | null; site: string | null; jobs_url: string | null; yc: boolean; sources: string[]; notes?: string | null };
export type BookPerson = { id: string; company_id: string; name: string; title: string | null; email: string | null; linkedin_url: string | null; reached_out: boolean };
export type BookMail = { company: string | null; recipient: string; sent_at: string; replied: boolean };

export type BookRow = BookCompany & { people: BookPerson[]; lastAt: string | null; lastLabel: string };
export type BookFilter = "contacts" | "emailed" | "all";

const dmy = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function bookRows(companies: BookCompany[], people: BookPerson[], mail: BookMail[]): BookRow[] {
  return companies.map((c) => {
    const mine = people.filter((p) => p.company_id === c.id);
    const emails = new Set(mine.flatMap((p) => (p.email ? [p.email.toLowerCase()] : [])));
    const key = companyKey(c.name);
    const sent = mail.filter((m) => emails.has(m.recipient.toLowerCase()) || (m.company && companyKey(m.company) === key)).sort((a, b) => b.sent_at.localeCompare(a.sent_at));
    const last = sent[0];
    return { ...c, people: mine, lastAt: last?.sent_at ?? null, lastLabel: last ? `${last.replied ? "replied" : "emailed"} ${dmy(last.sent_at)}` : "never" };
  });
}

export function filterBook(rows: BookRow[], f: { q: string; mode: BookFilter; source?: string }): BookRow[] {
  const q = f.q.trim().toLowerCase();
  return rows
    .filter((r) => (f.mode === "contacts" ? r.people.length > 0 : f.mode === "emailed" ? !!r.lastAt : true))
    .filter((r) => !f.source || f.source === "all" || r.sources.includes(f.source))
    .filter((r) => !q || [r.name, r.domain ?? "", r.site ?? "", ...r.people.flatMap((p) => [p.name, p.email ?? "", p.title ?? ""])].some((t) => t.toLowerCase().includes(q)))
    .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name));
}

/** Plain text a friend can read: one company per line with the people there (names and titles, no emails). */
export function friendList(rows: BookRow[]): string {
  return rows
    .filter((r) => r.people.length > 0)
    .map((r) => `${r.name}: ${r.people.map((p) => (p.title ? `${p.name || "?"} (${p.title})` : p.name || "?")).join(", ")}`)
    .join("\n");
}
