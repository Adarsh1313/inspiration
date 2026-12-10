// Pure logic for the jobs pipeline: keys, stages, run scheduling, Apollo budget, CSV import and step results. No I/O.

export type Stage = "people" | "ready" | "drafted" | "reached-out" | "replied" | "interview" | "closed";
export const STAGES: Stage[] = ["people", "ready", "drafted", "reached-out", "replied", "interview", "closed"];
export const STAGE_LABEL: Record<Stage, string> = {
  people: "People needed",
  ready: "Ready to draft",
  drafted: "Drafted",
  "reached-out": "Reached out",
  replied: "Replied",
  interview: "Interview",
  closed: "Closed",
};
export type RunKind = "find-jobs" | "fetch-jobs" | "find-people" | "draft-all" | "run-all" | "after-yes" | "send-now" | "nudge" | "enrich-cards" | "gmail-import" | "sync-tracking";
export const RUN_LABEL: Record<RunKind, string> = {
  "find-jobs": "Find jobs (LinkedIn, in Chrome)",
  "fetch-jobs": "Find jobs",
  "find-people": "Find people",
  "draft-all": "Draft all",
  "run-all": "Run all",
  "after-yes": "People, teardown and drafts",
  "send-now": "Send now",
  nudge: "Nudge",
  "enrich-cards": "Fix design cards",
  "gmail-import": "Re-import Gmail",
  "sync-tracking": "Sync tracking",
};

const SUFFIX = /\b(pvt|private|ltd|limited|inc|llc|technologies|technology|labs|ai|\(yc [a-z]\d{2}\))\b\.?/g;

/** Company identity: lowercase, punctuation and legal suffixes dropped ("Jar Pvt Ltd" = "jar"). */
export function companyKey(name: string): string {
  const k = name.toLowerCase().replace(/\(yc [a-z]\d{2}\)/g, "").replace(SUFFIX, "").replace(/[^a-z0-9]+/g, " ").trim();
  return k || name.trim().toLowerCase();
}

/** The YC batch in a name like "SuperKalam (YC W23)", if any. */
export function ycBatch(name: string): string | null {
  return name.match(/\(YC\s+([SWFX]\d{2})\)/i)?.[1]?.toUpperCase() ?? null;
}

/** A role's identity for dedupe across sources. */
export function roleKey(company: string, role: string): string {
  return `${companyKey(company)}::${role.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
}

/** The stage a role should be in, from its contacts and drafts. Reached-out and later only move forward by outreach. */
export function nextStage(current: Stage, contacts: { email: string | null }[], drafts: { status: string }[]): Stage {
  if (current === "reached-out" || current === "replied" || current === "interview" || current === "closed") return current;
  if (drafts.some((d) => d.status === "sent")) return "reached-out";
  if (drafts.length > 0) return "drafted";
  if (contacts.some((c) => c.email)) return "ready";
  return "people";
}

/** The daily 5:45 Find runs unless another Find was queued or ran in the last 12 hours (so a double trigger never fetches twice). */
export function shouldSchedule(runs: { kind: string; trigger: string; created_at: string; status: string }[], now: Date): boolean {
  const since = now.getTime() - 12 * 60 * 60 * 1000;
  return !runs.some((r) => (r.kind === "find-jobs" || r.kind === "fetch-jobs" || r.kind === "run-all") && r.status !== "failed" && new Date(r.created_at).getTime() >= since);
}

/** How many Apollo reveals this run may still use. */
export function apolloBudget(used: number, cap = 20): number {
  return Math.max(0, cap - used);
}

/** Minimal RFC 4180 CSV parser: quotes, escaped quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

export type ImportRow = {
  company: string;
  role: string;
  url: string | null;
  date: string | null;
  fitNote: string | null;
  emails: string[];
  subject: string | null;
  draft: string | null;
  /** The sheet's Approve tickbox: true / false, or null when the tab has none. */
  approved: boolean | null;
  reachedOut: boolean;
};

const HEADER: Record<keyof Omit<ImportRow, "emails" | "reachedOut">, RegExp> = {
  company: /^(company( name)?|organisation|organization)$/,
  role: /^(role|title|position|job( title)?|role \/ subject)$/,
  url: /^(role link|link|url|job (url|link)|jd( link)?|apply link)$/,
  date: /^(date|found( on)?|added|first sent)$/,
  fitNote: /^(fit.*|notes?)$/,
  subject: /^subject( line)?$/,
  draft: /^(draft.*|email( body)?|body)$/,
  approved: /^approved?$/,
};

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/**
 * Map one sheet tab (header row + rows) into import rows. Any column named like an email/contact holds addresses.
 * `reachedOut` marks tabs such as "Reached Out".
 */
export function csvRowsToImport(table: string[][], opts: { reachedOut?: boolean } = {}): ImportRow[] {
  const [header, ...rows] = table;
  if (!header) return [];
  const names = header.map((h) => h.trim().toLowerCase().replace(/\s*\(.*\)$/, ""));
  const col = (k: keyof typeof HEADER) => names.findIndex((n) => HEADER[k].test(n));
  const idx = Object.fromEntries((Object.keys(HEADER) as (keyof typeof HEADER)[]).map((k) => [k, col(k)])) as Record<keyof typeof HEADER, number>;
  const emailCols = names.flatMap((n, i) => (/(contact|email|recipient)/.test(n) && i !== idx.draft && i !== idx.subject ? [i] : []));
  const get = (r: string[], i: number) => (i >= 0 ? r[i]?.trim() || null : null);

  return rows.flatMap((r) => {
    const company = get(r, idx.company);
    const role = get(r, idx.role);
    if (!company || !role) return [];
    const emails = emailCols.flatMap((i) => (r[i] && !/\[merged\]/i.test(r[i]) ? (r[i].match(EMAIL) ?? []) : [])).map((e) => e.toLowerCase());
    return [
      {
        company,
        role,
        url: get(r, idx.url),
        date: get(r, idx.date),
        fitNote: get(r, idx.fitNote),
        emails: [...new Set(emails)],
        subject: get(r, idx.subject),
        draft: get(r, idx.draft),
        approved: idx.approved >= 0 ? /^(true|yes|1|x)$/i.test(get(r, idx.approved) ?? "") : null,
        reachedOut: !!opts.reachedOut,
      },
    ];
  });
}

/** Roles a Find step returned. Anything malformed is dropped, never written. */
export type FoundRole = { company: string; role: string; url: string; source: string; fit: "high" | "medium" | "low"; fit_note: string; jd_text?: string; yc?: boolean; years_asked?: string | null; about?: string | null; site?: string | null };

/** Years asked, as the JD states it. Returns the label for the chip and whether it is a stretch (the top of the range is 3+). */
export function yearsInfo(raw: string | null | undefined): { label: string; stretch: boolean } | null {
  const t = (raw ?? "").trim().toLowerCase();
  if (!t) return null;
  if (/fresh|entry|early|graduate|no experience/.test(t)) return { label: "Freshers", stretch: false };
  const nums = [...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  if (!nums.length) return null;
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const plus = /\+|more|above|min/.test(t) && nums.length === 1;
  const label = plus ? `${lo}+ yrs` : lo === hi ? `${lo} ${lo === 1 ? "yr" : "yrs"}` : `${lo}–${hi} yrs`;
  return { label, stretch: hi >= 3 || plus };
}

export function parseFoundRoles(raw: unknown): FoundRole[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { roles?: unknown })?.roles) ? (raw as { roles: unknown[] }).roles : [];
  return list.flatMap((x) => {
    const r = x as Record<string, unknown>;
    const fit = r.fit === "high" || r.fit === "medium" || r.fit === "low" ? r.fit : null;
    if (typeof r.company !== "string" || typeof r.role !== "string" || typeof r.url !== "string" || !fit) return [];
    if (!/^https?:\/\//.test(r.url)) return [];
    return [{
      company: r.company.trim().slice(0, 120),
      role: r.role.trim().slice(0, 160),
      url: r.url,
      source: typeof r.source === "string" ? r.source.slice(0, 30) : "web",
      fit,
      fit_note: typeof r.fit_note === "string" ? r.fit_note.slice(0, 500) : "",
      jd_text: typeof r.jd_text === "string" ? r.jd_text.slice(0, 20000) : undefined,
      yc: r.yc === true,
      years_asked: typeof r.years_asked === "string" ? r.years_asked.trim().slice(0, 30) || null : null,
      about: typeof r.about === "string" ? r.about.trim().slice(0, 240) || null : null,
      site: typeof r.site === "string" && /^https?:\/\//.test(r.site) ? r.site.slice(0, 300) : null,
    }];
  });
}

/** The kind of person a contact is. It picks the email skill: founders get the founder note, HR the HR one, PMs the founder-style short note. */
export const PERSON_ROLES = ["founder", "hr", "pm", "other"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];
export const PERSON_ROLE_LABEL: Record<PersonRole, string> = { founder: "Founder", hr: "HR", pm: "PM", other: "Other" };
export const PERSON_ROLE_SKILL: Record<PersonRole, string> = {
  founder: "founder-job-outreach-email",
  hr: "hr-job-outreach-email",
  pm: "founder-job-outreach-email",
  other: "founder-job-outreach-email",
};

export function isPersonRole(v: unknown): v is PersonRole {
  return typeof v === "string" && (PERSON_ROLES as readonly string[]).includes(v);
}

/** Guess a role from a job title when none was set. */
export function guessPersonRole(title: string | null | undefined): PersonRole {
  const t = (title ?? "").toLowerCase();
  if (/\b(hr|human resources|talent|recruit|people (ops|operations|partner)|hiring)\b/.test(t)) return "hr";
  if (/\b(founder|ceo|co-?founder|cto|coo|chief)\b/.test(t)) return "founder";
  if (/\b(product|pm|head of product|cpo)\b/.test(t)) return "pm";
  return "other";
}

/** Group items by company (id, else lowercased name), keeping the order of first appearance. */
export function groupByCompany<T extends { company_id: string | null; company: string | null }>(items: T[]): { key: string; company: string; companyId: string | null; items: T[] }[] {
  const map = new Map<string, { key: string; company: string; companyId: string | null; items: T[] }>();
  for (const it of items) {
    const key = it.company_id ?? `name:${(it.company ?? "").toLowerCase()}`;
    const g = map.get(key) ?? { key, company: it.company ?? "Unknown company", companyId: it.company_id, items: [] };
    g.items.push(it);
    map.set(key, g);
  }
  return [...map.values()];
}

/** What a find-jobs run left behind, stored on run_requests.result. Anything malformed is dropped. */
export type RunResult = {
  found: { id: string | null; company: string; role: string; url: string | null; years: string | null }[];
  coverage: { source: string; seen: number; opened: number; passed: number; note: string }[];
  inbox_adds: number;
  cost_usd: number | null;
};

export function parseRunResult(raw: unknown): RunResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const found = (Array.isArray(r.found) ? r.found : []).flatMap((x) => {
    const f = x as Record<string, unknown>;
    return typeof f.company === "string" && typeof f.role === "string" ? [{ id: str(f.id), company: f.company, role: f.role, url: str(f.url), years: str(f.years) }] : [];
  });
  const coverage = (Array.isArray(r.coverage) ? r.coverage : []).flatMap((x) => {
    const c = x as Record<string, unknown>;
    return typeof c.source === "string" ? [{ source: c.source, seen: num(c.seen), opened: num(c.opened), passed: num(c.passed), note: str(c.note) ?? "" }] : [];
  });
  return { found, coverage, inbox_adds: num(r.inbox_adds), cost_usd: typeof r.cost_usd === "number" ? r.cost_usd : null };
}
