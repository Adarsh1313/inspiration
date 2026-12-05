// Laptop runner: Haiku reads each new real reply once and suggests Interview / Rejected / Replied. It never moves a status.
import type pg from "pg";
import { parseSuggestion, suggestPrompt } from "../../site/src/lib/reply-suggest";
import { askHaiku } from "./haiku";

/** Classify up to `limit` replies that have no suggestion yet. A failed call stores "replied" so it is never retried. */
export async function classifyReplies(client: pg.Client, limit = 5): Promise<number> {
  const { rows } = await client.query<{ id: string; subject: string; reply_snippet: string; company: string | null }>(
    `select id, subject, reply_snippet, company from public.outreach_emails
      where reply_at is not null and reply_suggestion is null and coalesce(reply_snippet, '') <> ''
      order by reply_at limit $1`,
    [limit],
  );
  for (const r of rows) {
    let read = parseSuggestion("");
    try {
      read = parseSuggestion(await askHaiku(suggestPrompt({ subject: r.subject, snippet: r.reply_snippet, company: r.company }), 90_000));
    } catch {
      /* keep the "replied" fallback */
    }
    await client.query("update public.outreach_emails set reply_suggestion = $2, reply_suggestion_reason = $3 where id = $1 and reply_suggestion is null", [r.id, read.suggestion, read.reason || null]);
  }
  return rows.length;
}
