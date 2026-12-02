# Hub v3: make it usable

Source: brain dump of 2 Dec 2026. Goal: a hub Adarsh opens every day because it is fast and shows only what needs him. Agents do the legwork; he approves, steers and applies.

Pipeline map (editable whiteboard): https://claude.ai/artifact/FMcQigS8WJ4fRKaCedHXAw

## Already done (5caf6e4)

- **Perf root cause:** `site/vercel.json` lost `regions: ["bom1"]` on 30 Nov (Today B-C commit), so every server render ran in Washington (iad1) against Supabase in Mumbai (ap-south-1). Each page waits on 2–3 sequential cross-world round trips, plus a `getUser()` call to Supabase Auth in the proxy on every request (prefetches included). With no `loading.tsx`, a click showed nothing until the server finished, so it felt like it needed several clicks.
- Fixed: bom1 restored, proxy uses `getClaims()`, `(app)/loading.tsx` skeleton.
- find-jobs prompt now requires all ten sources, reads years asked from the JD, flags 1–3 yr roles as stretch, and returns per-source coverage. The runner logs role names and coverage.

## Decisions (proposed, confirm in grilling)

### Cross-cutting
- **Counts as an action:** a note, project entry, thought or watch note counts toward Today only if it is non-empty and unchanged for 60 minutes. Same rule everywhere (one helper).
- **Shortcuts:** one `?` key and an info button in the top bar open a shortcuts sheet. Watch notes show their own shortcuts inline under the note box.
- **Speed after the region fix:** client tabs on /jobs (switch views without a server round trip), and pages read only the columns they show.

### Today
- Actions: stronger category colours (meet contrast on dark), calendar takes the full width when no day is open; the day panel is an overlay that closes on outside click / Esc instead of staying open.
- Brief: items that repeat for 2+ days move to an **Ongoing** list under Past briefs (max 5 past briefs shown). The daily brief shows only what is new.
- Past briefs carry their date ("Tuesday 1 December"); an open past brief is clearly marked as past (label + tinted frame).
- **Build now** rebuilds today's brief from the last 24 hours of hub activity and saves it. It does not email; only the 7:15 cron emails.
- A Claude queue strip: what agents did today, one-line Haiku summary each, done / picked up.

### Jobs (biggest)
- **Inbox:** right-side drawer per role: readable JD (paragraphs, bullets), years asked as a big chip, fit note, apply link, Yes / No. Imported roles get years asked + fit filled by the next run.
- **On Yes:** find people + brief + draft run on their own; the role lands in Pipeline with drafts ready. The human steps are approve and send.
- **Pipeline:** grouped by company (from email domain or subject), people inside. Reached-out people need no name/LinkedIn/email fields. People needed: add several people, each with a role (founder / HR / PM) that picks the email skill.
- **Companies:** a "reach out later" list: name, one line on what they do, YC batch, site. No LinkedIn URL column.
- **Runs:** each run expands to roles found (linked), coverage per source, Inbox adds, cost (API-equivalent; on Pro it uses session limit) and session usage before/after if the CLI exposes it.

### Cold email
- Fix the 0 count (investigate: nav count vs outreach query).
- Default view: only threads linked to a role. Everything else (needs follow-up, open) behind a filter; the email tracker dashboard owns the rest. Drop non-job emails by subject.
- Nudge shows days waiting, with a left stripe: yellow at 2 days, red at 5.

### Projects
- UI/UX pass: less scrolling, fixed button positions, labelled links (GitHub, Live site → landing page, Local).
- Check and update the 8 active projects' live / repo links.
- **Send to Claude** creates a Claude session in that project (Haiku reads the code and the note, writes a structured GitHub issue). No raw issue from the note.

### Design
- Senior-UX pass on /design and the sidebar: grouped filters with labels, consistent spacing, built from the reference source rather than borrowed components.
- Health checks: show what each issue is and a one-click fix (enrich-cards) instead of a bare count.

### Thoughts (feasibility, answer: yes)
- A group maps to a project folder. Send to Claude writes a `claude_requests` row; the laptop runner opens `claude -p` in that folder and resumes the group's stored session id (first time: grill-style questions written back to the hub for you to answer, since headless runs can't chat).
- Traffic light per note/group from request status: yellow = waiting on you, green = done, check it.
- Cost: Haiku for routing and summaries is small; a Sonnet grill or build turn costs a slice of a Pro session each. Batch sends per group to keep it down.

## Open questions
1. Approving in the Inbox auto-runs people + drafts: OK to spend a run on every Yes, or batch Yeses nightly?
2. Stretch roles (1–3 yrs): show in Inbox with a flag, or hide?
3. Thoughts → Claude: which groups map to which folders (e.g. Teardowns → ?).

## Progress
- [x] Perf: region, proxy auth, loading state
- [x] find-jobs: all sources, coverage, experience filter
- [ ] Jobs A: client tabs, Inbox drawer, years-asked chip
- [ ] Jobs B: Pipeline by company, multi-person people-needed with role → skill
- [ ] Jobs C: Runs detail (roles, coverage, cost), Companies as reach-out list
- [ ] Jobs D: auto people + drafts on Yes
- [ ] Cold email: zero count, role-linked default, nudge age stripe
- [ ] Today: colours, full-width calendar, closing panel, dated past briefs, Ongoing list, Claude queue strip
- [ ] Cross-cutting: 60-minute action rule, shortcuts sheet
- [ ] Projects: UI pass, link labels and check, Send to Claude via Haiku session
- [ ] Design: filters and sidebar UX pass, health-check fixes
- [ ] Thoughts: group → folder mapping, traffic lights
