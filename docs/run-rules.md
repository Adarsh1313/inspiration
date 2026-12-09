# Run rules: what runs, when, and what it may show

Working list to fine-tune. "Now" is how the code behaves on 2026-12-09; "Want" is from the user's notes the same day. Times are IST.

## Shared rules (every run)

1. One morning window. Every nightly run finishes before the brief is written at 7:15 am.
2. A run with nothing new writes nothing and shows "no change" in Overnight runs (it is never left out silently).
3. The brief is words, not lists: one or two lines per page, names capped at 3 then "and N more".
4. "Needs you" only holds things you can act on today: a reply, a draft to send, roles to decide, a chat left open. At most 5.
5. Anything open for 7+ days moves to Long view and stops repeating in the brief.
6. Summaries use Claude Haiku. Short bullet points, fixed format, no prose.
7. Nothing sends, merges or deletes on its own.
8. A failed run shows in Overnight runs in orange with its one-line reason.

## Per page

| Page | Now | Want | Open question |
|---|---|---|---|
| Today: brief | Vercel cron 7:15 am builds the brief (Needs you, Overnight, Cold email, Design, Notes, Yesterday) and emails it. Lists every reply and up to 8 opens. | Left: Brief with a History button (past briefs). Needs you first, then one or two lines per page. No Yesterday section, no Actions list. Right: Overnight runs (each run, time, result), Long view, Calendar. | Decided: page only, no email. |
| Jobs: fetch | Wed and Fri 9:00 (laptop Task Scheduler), only if the laptop is awake. Haiku reads years from up to 40 JDs. | Daily, before 7:15, so the brief can say what it found. | Decided: laptop, daily 6:30, wake-to-run. |
| Jobs: pipeline | Start outreach queues people (Apollo), teardown (founders), drafts (Haiku by default). Runs on the laptop. | Unchanged. | |
| Cold email | Cloud routine at midnight reads Gmail Sent (last 2 days) since 1 Dec (v4). Skips personal and robot addresses. Links each email to a role by draft, then by company domain. The tracker extension adds opens. | Every business email sent in December (from 1 Dec), not 7 Dec. Leave out personal mail (gmail.com and similar). Same rows as Pipeline. Emails sent while the tracker was down are counted from Sent mail and replies. Pipeline roles with no email sent stay out of Cold email. | Decided: General, read-only, no Pipeline row. |
| Loops | Laptop task at 11:30 pm reads Claude Code sessions from the last 1.5 days. Haiku writes up to 3 loops per project (done, left). claude.ai chats are not read. | Daily log per day, split by project. Each loop links to its session so you land on the last reply. Open loops show in Today's Needs you. | Decided: Claude Code sessions only. |
| Projects | Cloud routine at midnight opens PRs for approved issues. Laptop syncs GitHub issues every 15 min. Haiku drafts issues from ideas. | Same night run. Flag ideas never turned into issues. Save the Claude session link on each sent item; Done shows PR + chat. | |
| Design | Capture runs when a card is added (and every 2 h). Enrich only runs from the "Fix with Claude" button. Health re-checks every card after each add. | Run with the morning batch, only when cards changed since the last run: capture, enrich new or edited cards, health. No change, no run. | |
| Watch notes | No run. | In the brief only if notes were saved yesterday. | |
| Thoughts | No run. | In the brief only if new text was written. | |
| Notepad | No run. | One line in the brief if it changed. | |

## Known issues found 2026-12-09

- Today said "Review 26 jobs" while New showed 6. The count included 20 roles parked in To be filtered. Fixed in code (not deployed yet).
- Skip could take the Jobs page down ("This page couldn't load") when the action failed, and the row only left after a full refresh. Fixed in code (not deployed yet): errors now show inline and the row leaves at once.
- Fixed in hub v4 slice 2: the fetch is daily 6:30 (wake-to-run) and the Design batch is daily 6:40; the stale Tue/Thu text is gone.
