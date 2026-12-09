# Hub redesign v4: brain dump, 2026-12-08

Wireframes: https://claude.ai/artifact/TiRA29Z4ATXUJTc9rH4fLa (Excalidraw-style canvas, 7 boards).
Status: wireframes drawn, nothing built, nothing deleted. Today's full redesign still to come from the user.

## Changes per page (round 2, 2026-12-08)

| Page | Decision |
|---|---|
| Command center | Removed. Controls and How it works move to page homes; "This week" dropped; health moves to Today. |
| Today | Top row: Laptop runner, Email tracker, LinkedIn session, Cloud routines. Rest of the redesign: later. |
| Jobs | Home: CTA, shortcuts, How it works on the left; tiles on the right. Funnel (Found, Outreach started, Sent, Replied) with 7d/15d/30d/All filter and a Settings button on the home and every subpage. Status on tiles and tabs: green "Working" for New, Pipeline, History, Cold email; yellow "Paused" for To be filtered and Companies. Subpages: Home button + tabs. |
| Cold email | Rebuilt in the Email Tracker's layout (Emails/Stats; Job outreach/General/Archived; All, Needs follow-up, Opened, Replied, Not opened, Bounced; search; Role and Sent filters; Columns; Status, To, Subject, Sent, First open, Last activity). Rows are the same records as Pipeline once sent, so counts match. Emails sent outside the hub (General): later. |
| Design | Superseded in round 3. |
| Loops, Watch notes | Home pattern approved. |
| Thoughts | Keep the current page. Add an info icon between title and subheading that shows a how-it-works diagram on hover. Notepad stays separate. |
| Projects | Approved layout: list + Add project, then the open project with GitHub, Live, Local icons, filter Pending / To-do / With Claude / Done. Add: info icon beside the Projects title, showing the flow on hover (Make issue = Claude Haiku drafts it); multi-select to-dos with "Send N to Claude"; each sent item stores its Claude Code session link; Done shows PR + chat links. Claude queue: one line per item. |
| Notepad | Unchanged. |

## Round 3 (2026-12-09)

| Page | Decision |
|---|---|
| Today | Simple. Health row on top. Left: Brief with a History button; Needs you (max 5) first, then one or two lines per page in words. Right: Overnight runs (time, run, result), Long view (ongoing items like design library issues), Calendar. Removed: Actions, Yesterday column, per-email lists. Board 6. |
| Design | Redesign after all (replaces "no change"). Minimal, Linear-like: shelf rail with short names, previews-only grid, one Filter popover (Source, Tags search, Mood) + search + Add. Hover: clip, title, one line. Card page unchanged. Info icon opens the design-process flow (board 9). |
| Runs | Rules per page in docs/run-rules.md. |

## Round 4: grill decisions (2026-12-09)

| Topic | Decision |
|---|---|
| Spec | One spec, docs/specs/hub-redesign-v4.md, one slice per page. |
| Old data | Back up to backups/pre-2026-12-06.json, then delete, as the last slice once new pages work. Keep projects, design cards, watch_items. |
| Brief email | Dropped. Brief lives on Today; History reads the existing briefs table. |
| Jobs fetch | Daily 6:30 IST on the laptop, Task Scheduler with wake-to-run. Missed run shows orange in Overnight runs. |
| Unmatched December emails | General tab in Cold email, read-only. No Pipeline row. |
| Loops source | Claude Code sessions only. No claude.ai chats. |
| Design run | Laptop, 6:30 window, only when cards changed: capture, enrich, health. Drop the 2-hourly capture; keep "Fix with Claude" as manual fallback. |
| Today terms | Needs you, Long view, Overnight runs, Health row: see GLOSSARY.md. |
| Old data, December | Keep any pre-6-Dec role with a December email, plus its contact and company. Delete the rest. |
| Jobs funnel | Found, Outreach started, Sent, Replied. Window filter counts each stage by its event date. |
| Working / Paused | Manual per-tab switch in Jobs Settings. Paused turns that tab's runs and counts off. |
| Needs you overflow | Rank: replies, drafts to send, roles to decide, open loops. Past 5: "and N more" linking to the page. |
| Long view exit | Leaves when done at its source, or on Dismiss. |
| Command center | Delete page and sidebar link in the first slice; /command-center redirects to /today. |
| Jobs fixes | Review-count and Skip fixes committed and deployed on their own, before the spec. |
| Projects send | "Send N to Claude" approves to-dos into the existing queue; the midnight cloud routine opens PRs and writes each session link back. Done shows PR + chat. |
| Slice order | 1 Command center out + Today; 2 Runs (daily fetch, Design batch, no brief email); 3 Jobs home + funnel + Working/Paused; 4 Cold email + General; 5 Design; 6 Projects; 7 Thoughts info icon; 8 Back up and delete old data. |

Grill complete 2026-12-09. Next: /to-spec into docs/specs/hub-redesign-v4.md.

## Data from before 2026-12-06 (IST), proposed for removal. Not deleted yet.

| Table (page) | Old rows | Total | Note |
|---|---|---|---|
| job_postings (Jobs) | 122 | 129 | 73 reached-out, 5 replied, 5 ready, 39 people. Removing these also removes their cold-email history. |
| companies (Jobs) | 325 | 330 | |
| contacts (Jobs, Cold email) | 163 | 169 | |
| notes (Thoughts) | 4 | 4 | Whole wall |
| note_groups (Thoughts) | 2 | 2 | |
| claude_requests (Projects) | 2 | 2 | Both approved |
| project_entries (Projects) | 4 | 4 | None marked done. Email Tracker and LocalFlow are ticketed; Inspiration and Portfolio are open |
| projects | 8 | 8 | The projects themselves are kept |
| watch_items (Watch notes) | 2 | 2 | Kept if Watch notes is excluded |
| drafts, loops, notepad | 0 | | Nothing old |
| Design cards | n/a | | Kept |
