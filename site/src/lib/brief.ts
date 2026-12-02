// Pure: the morning brief from a plain data snapshot. Code only, no Claude.

export type BriefItem = { text: string; url?: string; tone?: "warn" | "good" };
export type BriefSection = { id: string; title: string; items: BriefItem[]; empty: string };

export type BriefData = {
  inbox: { id: string; company: string; role: string }[];
  pendingRequests: number;
  pendingPicks: { project: string; title: string }[];
  followUps: { recipient: string; subject: string }[];
  runs: { kind: string; status: string }[];
  draftsMade: number;
  nudgesDrafted: number;
  issuesOpened: { title: string; url: string }[];
  opens: { recipient: string; subject: string }[];
  replies: { recipient: string; subject: string }[];
  health: { issues: number; ranAt: string | null };
  watchSaved: number;
  watchNotes: number;
  thoughtsAdded: number;
  yesterday: { category: string; status: string; title: string }[];
  /** From the Command center read (R1). When set, "Needs you" shows its top items instead of repeating every pending list. */
  waiting?: { text: string; href: string; ageDays: number | null }[];
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildBrief(d: BriefData): BriefSection[] {
  const needs: BriefItem[] = [];
  if (d.inbox.length) needs.push({ text: `${plural(d.inbox.length, "new role")} in the jobs Inbox: ${d.inbox.slice(0, 3).map((r) => r.company).join(", ")}${d.inbox.length > 3 ? "…" : ""}`, url: "/jobs?tab=inbox" });
  if (d.pendingRequests) needs.push({ text: `${plural(d.pendingRequests, "Claude request")} waiting for approval`, url: "/projects" });
  if (d.pendingPicks.length) needs.push({ text: `${plural(d.pendingPicks.length, "design pick")} to approve (${[...new Set(d.pendingPicks.map((p) => p.project))].join(", ")})`, url: "/projects" });
  if (d.followUps.length) needs.push({ text: `Follow up with ${plural(d.followUps.length, "person", "people")}: ${d.followUps.slice(0, 3).map((f) => f.recipient).join(", ")}`, url: "/jobs/cold-email?filter=follow-up", tone: "warn" });

  const failed = d.runs.filter((r) => r.status === "failed");
  const overnight: BriefItem[] = [];
  if (d.runs.length) overnight.push({ text: `${plural(d.runs.length, "run")}${failed.length ? `, ${failed.length} failed (${failed.map((r) => r.kind).join(", ")})` : ", all fine"}`, url: "/jobs?tab=runs", tone: failed.length ? "warn" : undefined });
  if (d.draftsMade) overnight.push({ text: `${plural(d.draftsMade, "Gmail draft")} written`, url: "/jobs?tab=pipeline" });
  if (d.nudgesDrafted) overnight.push({ text: `${plural(d.nudgesDrafted, "follow-up")} drafted`, url: "/jobs/cold-email" });
  for (const i of d.issuesOpened) overnight.push({ text: `Issue opened: ${i.title}`, url: i.url });

  const cold: BriefItem[] = [
    ...d.replies.map((r) => ({ text: `Reply from ${r.recipient}: ${r.subject}`, url: "/jobs/cold-email?filter=replied", tone: "good" as const })),
    ...d.opens.slice(0, 8).map((o) => ({ text: `Opened by ${o.recipient}: ${o.subject}`, url: "/jobs/cold-email?filter=opened" })),
  ];
  if (d.opens.length > 8) cold.push({ text: `…and ${d.opens.length - 8} more opens`, url: "/jobs/cold-email?filter=opened" });

  const design: BriefItem[] = d.health.ranAt
    ? [{ text: d.health.issues ? `${plural(d.health.issues, "card issue")} in the library` : "Every card looks healthy", url: "/design", tone: d.health.issues ? "warn" : "good" }]
    : [];

  const notes: BriefItem[] = [];
  if (d.watchSaved) notes.push({ text: `${plural(d.watchSaved, "video or page", "videos or pages")} saved to Watch notes`, url: "/watch" });
  if (d.watchNotes) notes.push({ text: `${plural(d.watchNotes, "note")} written while watching`, url: "/watch" });
  if (d.thoughtsAdded) notes.push({ text: `${plural(d.thoughtsAdded, "thought")} added to the wall`, url: "/thoughts" });

  const byCat = new Map<string, number>();
  for (const e of d.yesterday) byCat.set(e.category, (byCat.get(e.category) ?? 0) + 1);
  const yFailed = d.yesterday.filter((e) => e.status === "failed");
  const yesterday: BriefItem[] = [
    ...(byCat.size ? [{ text: [...byCat].map(([c, n]) => `${c} ${n}`).join(" · "), url: "/today?view=actions" }] : []),
    ...yFailed.map((e) => ({ text: `Failed: ${e.title}`, tone: "warn" as const, url: "/today?view=actions" })),
  ];

  if (d.waiting) {
    needs.length = 0;
    for (const w of d.waiting) needs.push({ text: `${w.text}${w.ageDays ? ` (waiting ${plural(w.ageDays, "day")})` : ""}`, url: w.href, tone: (w.ageDays ?? 0) >= 2 ? "warn" : undefined });
    if (d.waiting.length) needs.push({ text: "Everything else waiting is in the Command center", url: "/" });
  }

  return [
    { id: "needs", title: "Needs you", items: needs, empty: "Nothing waiting on you." },
    { id: "overnight", title: "Overnight", items: overnight, empty: "Nothing ran overnight." },
    { id: "cold-email", title: "Cold email", items: cold, empty: "No new opens or replies." },
    { id: "design", title: "Design", items: design, empty: "No health check yet (pnpm design:health)." },
    { id: "notes", title: "Notes", items: notes, empty: "No new notes." },
    { id: "yesterday", title: "Yesterday", items: yesterday, empty: "No actions logged yesterday." },
  ];
}

export function briefText(sections: BriefSection[], day: string, base: string): string {
  const lines = [`Morning brief, ${day}`, ""];
  for (const s of sections) {
    lines.push(s.title.toUpperCase());
    if (!s.items.length) lines.push(`  ${s.empty}`);
    for (const i of s.items) lines.push(`  - ${i.text}${i.url ? ` (${i.url.startsWith("/") ? base + i.url : i.url})` : ""}`);
    lines.push("");
  }
  return lines.join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Email HTML. Mail clients can't load the hub's CSS or read oklch(), so the few colours are written out here as
 * sRGB equivalents of design/tokens.css (ink, muted, line, danger, accent).
 */
const MAIL = { ink: "#1f2126", muted: "#717680", line: "#e6e7ea", warn: "#c1352b", good: "#2f6fd6", font: "-apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif" };

export function briefHtml(sections: BriefSection[], day: string, base: string): string {
  const href = (u: string) => esc(u.startsWith("/") ? base + u : u);
  const body = sections
    .map((s) => {
      const items = s.items.length
        ? s.items
            .map((i) => `<li style="margin:0 0 6px;color:${i.tone === "warn" ? MAIL.warn : i.tone === "good" ? MAIL.good : MAIL.ink}">${i.url ? `<a href="${href(i.url)}" style="color:inherit">${esc(i.text)}</a>` : esc(i.text)}</li>`)
            .join("")
        : `<li style="margin:0;color:${MAIL.muted};list-style:none">${esc(s.empty)}</li>`;
      return `<h2 style="margin:20px 0 8px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:${MAIL.muted}">${esc(s.title)}</h2><ul style="margin:0;padding-left:18px;font-size:15px;line-height:1.5">${items}</ul>`;
    })
    .join("");
  return `<!doctype html><html><body style="margin:0;padding:24px;font-family:${MAIL.font};color:${MAIL.ink}"><div style="max-width:560px;margin:0 auto"><h1 style="margin:0 0 4px;font-size:20px">Morning brief</h1><p style="margin:0 0 8px;color:${MAIL.muted}">${esc(day)} · <a href="${esc(base)}/today" style="color:${MAIL.muted}">open in the hub</a></p><hr style="border:0;border-top:1px solid ${MAIL.line}">${body}</div></body></html>`;
}

/** Today's date in India (YYYY-MM-DD). */
export function istDay(now: Date): string {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
