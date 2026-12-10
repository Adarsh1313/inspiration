// Pure: the morning brief in words. Needs you first, then one or two lines per page. Code only, no Claude.
import { names, type Need } from "./today/needs";

export type BriefItem = { text: string; url?: string; tone?: "warn" | "good" };
export type BriefSection = { id: string; title: string; items: BriefItem[]; empty: string };

export type BriefData = {
  needs: { items: Need[]; more: number; moreHref?: string };
  jobs: { found: number; kept: number; fetched: boolean; newRoles: number };
  cold: { sent: number; to: string[]; replies: string[]; opens: number };
  loops: { sessions: number; projects: string[]; open: number };
  projects: { issues: number; prs: number };
  design: { added: number; issues: number };
  notes: { watch: number; notepad: boolean; thoughts: number };
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line per page; a page with nothing new is left out. */
export function pageLines(d: BriefData): BriefItem[] {
  const out: BriefItem[] = [];
  if (d.jobs.fetched) out.push({ text: `Jobs: the morning run found ${d.jobs.found} roles, kept ${d.jobs.kept}.`, url: "/jobs" });
  if (d.cold.sent || d.cold.replies.length || d.cold.opens) {
    const bits = [d.cold.sent ? `${d.cold.sent} sent to ${names(d.cold.to)}` : "", d.cold.replies.length ? plural(d.cold.replies.length, "reply", "replies") + ` (${names(d.cold.replies)})` : "", d.cold.opens ? plural(d.cold.opens, "open") : ""].filter(Boolean);
    out.push({ text: `Cold email: ${bits.join(", ")}.`, url: "/jobs/cold-email" });
  }
  if (d.loops.sessions) out.push({ text: `Loops: ${plural(d.loops.sessions, "session")} in ${names(d.loops.projects)}${d.loops.open ? `, ${d.loops.open} left open` : ""}.`, url: "/loops" });
  if (d.projects.issues || d.projects.prs) out.push({ text: `Projects: ${[d.projects.issues ? plural(d.projects.issues, "issue") + " made" : "", d.projects.prs ? plural(d.projects.prs, "PR") + " opened" : ""].filter(Boolean).join(", ")}.`, url: "/projects" });
  if (d.design.added) out.push({ text: `Design: ${plural(d.design.added, "card")} added.`, url: "/design" });
  const notes = [d.notes.watch ? `${plural(d.notes.watch, "watch note")} saved` : "", d.notes.notepad ? "Notepad changed" : "", d.notes.thoughts ? `${plural(d.notes.thoughts, "new thought")}` : ""].filter(Boolean);
  if (notes.length) out.push({ text: `Notes: ${notes.join(". ")}.`, url: "/watch" });
  return out;
}

export function buildBrief(d: BriefData): BriefSection[] {
  const needs: BriefItem[] = d.needs.items.map((n) => ({ text: n.text, url: n.href, tone: n.kind === "reply" ? "good" : undefined }));
  if (d.needs.more) needs.push({ text: `and ${d.needs.more} more`, url: d.needs.moreHref ?? "/today" });
  return [
    { id: "needs", title: "Needs you", items: needs, empty: "Nothing waiting on you." },
    { id: "pages", title: "By page", items: pageLines(d), empty: "Nothing new on any page." },
  ];
}

/** Today's date in India (YYYY-MM-DD). */
export function istDay(now: Date): string {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Plain-text email body. */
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
const MAIL = { ink: "#241f1b", muted: "#6e655d", line: "#e9e2d9", warn: "#b3362b", good: "#8a5a14", font: "-apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif" };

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
