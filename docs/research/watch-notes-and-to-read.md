# Watch notes nudge, To-read capture, job capture, To-do: research

Date: 2026-12-05. Method: web search (standard). Items marked (unverified) came from memory or thin sources, not a fetched doc.

## 1. TL;DR

- Nobody good auto-prompts mid-video. Every YouTube note-taker found is user-initiated: one hotkey (Alt+N, Alt+P) opens a timestamped note box. The nudge is the odd one out. Make it opt-in-by-gesture, or end-of-video only.
- Best timing for a nudge: not at 8 s. Use (a) a quiet, non-modal chip after real engagement (about 25-30% watched or 3 min, whichever is later), (b) at pause, or (c) at video end. Never during fullscreen playback, never twice per video.
- Dismiss: Esc is risky on YouTube (exits fullscreen/dialogs). Use a page-level key listener that only fires while the nudge is visible and swallows the key, plus auto-fade at 6-8 s, plus a "don't nudge on this channel / ever" escape.
- Capture is a hotkey everywhere that matters: Readwise Reader extension = Alt+R (default, rebindable), Raindrop = Ctrl/Cmd+Shift+S (Alt+Shift+S Firefox), Instapaper reportedly Ctrl+Shift+S (unverified). Job tools (Simplify, Teal, Huntr) have no hotkey, only click. A job-save hotkey is a real gap, not a copied pattern.
- Omnivore died as an acqui-hire (ElevenLabs, hosted service off 15 Nov 2024). Pocket was closed by Mozilla to refocus on Firefox (8 Jul 2025). Lesson for a personal hub: own your data, keep a plain export (JSON/Markdown) from day one.
- chrome.commands: max 4 suggested_key defaults; must include Ctrl or Alt; Ctrl+Alt banned. Only declare 3-4 defaults. Extras are user-assignable at chrome://extensions/shortcuts.

## 2. Competitor table

| Product | Capture | Prompt timing | Library / triage | Idea to steal |
|---|---|---|---|---|
| Video Notes for YouTube (Firefox) | Alt+N opens note at current time; video pauses while typing, resumes on save | Never prompts; user-initiated | Notes become markers on the timeline | Timeline markers for saved notes; pause-while-typing, resume on save |
| NattyNote | Alt+P pause + prompt, Alt+Enter save; Alt+U note without pausing | User-initiated | Per-video notes | Two modes: pause vs no-pause hotkey |
| YouTube Timestamp Notes (Chrome) | Alt+N; notes panel embedded in YouTube | User-initiated | Panel visible beside player | Click note to seek |
| Glasp | Highlight text on pages and YouTube transcript, pick colour from popup; separate YouTube Summary extension (toolbar click) | User-initiated | Highlights + notes in one web dashboard, social sharing | Highlights and notes in one library regardless of source (this is your unified library) |
| Readwise Reader | Extension: Alt+R saves clean copy to Inbox (rebindable); `A` adds URL in web app; Cmd/Ctrl+K palette; `?` shortcut sheet | None | Inbox, Later, Shortlist, Archive; Feed for subscriptions; highlight/tag/annotate by keyboard; Ghostreader AI summary (unverified detail) | Command palette + `?` sheet; Inbox then Later then Archive triage by keyboard |
| Readwise (daily review) | Highlights sync in | Daily email + in-app review | Mastery spaced-repetition (half-life model); Themed Reviews by tag/book | Daily review of 5-10 random highlights, cloze/Q&A upgrade |
| Snipd | Headphone tap (single/triple, sources disagree) captures the moment before and after | Never interrupts; capture is a gesture; also Auto-Snipping | Snip = transcript + AI title + takeaways; export to Readwise, Notion | Capture a window around the moment (before and after), AI-titled |
| Recall | Extension on YouTube/articles/PDF; AI summary saved to KB | User-initiated; "augmented browsing" shows related saved items live | Auto-categorised, auto-linked; flashcards and quizzes with spaced repetition | Show "you already saved something related" on a page |
| Eightify / NoteGPT / Mindstone | Click-to-summarise side panel (unverified, not fetched) | On click | Mostly ephemeral summaries; thin library | Summary-on-demand only, never auto |
| Notion Web Clipper | Toolbar click, pick database (unverified) | On click | Lands in a database with properties | Save to a typed database row with status property |
| Matter | Extensions on web/mobile | None | Unified inbox (newsletters, RSS), reading-goal streaks, AI summaries, syncs highlights to Readwise/Notion/Obsidian | Streak or daily goal (use lightly) |
| Instapaper | Extension; Ctrl+Shift+S reported by reviewers (unverified); users ask for rebinding | None | Simple queue, folders, archive | Minimal queue is enough; do not over-build |
| Raindrop.io | Ctrl/Cmd+Shift+S save bookmark/highlight (Alt+Shift+S Firefox); rebind via browser | None | Collections, tags, highlights | Same-key save + highlight, rebindable |
| Cubox | Not found | Not found | Not found | n/a |
| Omnivore (dead) | Extension + mobile share | None | Labels, highlights, notebook; open source | Shut down: team acqui-hired by ElevenLabs, hosted service ended 15 Nov 2024; code still open source but heavy to self-host. Keep export simple |
| Pocket (dead) | Extension | None | Queue + recommendations | Closed 8 Jul 2025 by Mozilla "to focus on Firefox". Never depend on a vendor queue |
| Arc / Dia | Not researched in depth | n/a | n/a | Skipped (low relevance) |
| Simplify | Click on job page; autofill (no hotkey found) | On job-page load, passive | Tracker of saved/applied | Auto-detect job page and offer a one-click save |
| Teal | Toolbar click on listing; works on any page; bookmark | Passive | Job tracker with statuses | "Works on any page" fallback with manual fields |
| Huntr | Pick board + stage, click Save to Board | None | Kanban board | Stage chosen at save time |
| Job Scout Shortcuts (3rd party) | Custom hotkeys to save job on LinkedIn, Indeed, Handshake | None | Per-site | Proof there is demand for a job-save hotkey |

Not found / unverified: Tella, Mindstone, Language Reading with YouTube specifics; Cubox shortcuts; Ghostreader details; Arc/Dia. Do not cite them as facts.

## 3. Patterns that matter

Nudge timing
- Evidence says the field default is "no auto prompt". The ones that interact do so on a gesture and pause/resume around the note.
- Better moments than 8 s: pause event (user already stopped), end of video (ended event), chapter boundary, or after meaningful watch time. Show once per video, store "dismissed" per video id.
- Respect context: no nudge in fullscreen, theater with captions on, or while ads play. Back off after 2 consecutive dismissals (snooze for the day), then stop.
- Idle detection (chrome.idle) is for tab-level absence, not for note prompts. Use only to avoid showing the chip when the user is away.

Accessible dismissible toast (from W3C WAI list discussion, Red Hat, Chrome guidance)
- Container pre-mounted in DOM with `role="status"` (polite) for routine nudges; reserve `role="alert"` for errors.
- If the toast has an action, do not auto-dismiss; give a visible Dismiss button with an accessible name.
- Pause the timer on hover and focus; resume on leave/blur.
- Honour prefers-reduced-motion (fade only, no slide).
- WCAG 2.2.1 applicability to toasts is disputed; the safe rule is: informational and auto-fade is fine, actionable stays until dismissed.

Chrome shortcut rules (chrome.commands docs)
- At most 4 `suggested_key` defaults; more commands allowed, user binds them manually.
- Must include Ctrl or Alt; Ctrl+Alt not permitted; some browser/OS shortcuts always win.
- If another extension holds the key, yours silently does not register. On first install call `chrome.commands.getAll()`, find commands with empty `shortcut`, and tell the user once.
- Reserve `_execute_action` for the toolbar action only if needed.

YouTube key collisions (YouTube help page)
- k play/pause, j/l seek 10 s, f fullscreen, m mute, c captions, t theater, i miniplayer, Esc exit fullscreen/close dialog, Shift+? shows list.
- Single letters collide with YouTube when a content-script key listener is used. Use chrome.commands with Alt chords (Alt+N style, as the YouTube note-takers do). For in-page keys when the nudge or note box is focused, `stopPropagation` and only while it is open.
- Never bind plain letters while an input is focused; ignore events when `event.target` is an input/textarea/contenteditable.

## 4. Recommendations

### 4.1 Nudge shortcut and timing (ranked by value/effort)

1. Move the nudge off the 8 s trigger. New rule: show a small non-modal chip at the first of: video pause (after 60 s watched), 30% progress, or video end. Once per video. Effort: low. Value: highest, directly fixes the complaint.
2. Dismiss key. Default `Alt+Shift+N`-style is overkill; use two bindings:
   - `Alt+N` (chrome.commands, suggested) opens the note box at the current time and pauses; saving resumes (copies Video Notes for YouTube).
   - While the chip is visible only, `Esc` dismisses it and stops propagation (so it does not also exit fullscreen). After dismiss, focus returns to the player.
   Effort: low.
3. Auto-fade at 6-8 s with pause on hover/focus; `role="status"`, named Dismiss button, reduced-motion fade only. Effort: low.
4. Escalating quiet: dismiss twice in a row = no nudge for the rest of the day; third time = ask once "Stop nudging?" with a persistent setting in the popup (Off / End of video only / On pause). Effort: low-medium.
5. Optional later: a timeline marker for each saved note and click-to-seek in the hub. Effort: medium. Value: medium.

### 4.2 To-read capture and read-to-notes flow

1. Shortcut: `Alt+R` saves the current tab URL to To-read (same default as Reader's extension, easy to remember). Toast confirms with "Saved. Undo" for 5 s. If the URL is already saved, say so instead of duplicating. Effort: low. Value: high.
2. Also: right-click link to Save to To-read (context menu), so any link, not only the open tab. Effort: low.
3. Data model: one `items` table with `kind` (video | article | job | link), `status` (inbox | later | reading | done | archived), `source_url`, `saved_at`, `note`, `highlights[]`. To-read and Watch notes are views over the same table, filtered by status. This makes "flows into Watch notes" a status change, not a copy. Effort: medium. Value: high.
4. Read to notes transition (promotion rules): an item moves to the notes library when (a) the user adds a note or highlight, or (b) marks it Done. Done without a note shows a prompt with a one-line field "Takeaway?" (skippable). Effort: low-medium.
5. Triage page: Inbox, Later, Archive with keyboard (j/k move, e archive, l later, Enter open), like Reader. Items untouched for 30 days get auto-flagged "stale", not deleted. Effort: medium.
6. Resurfacing: weekly digest (or in-hub "Review" card) of 5 random notes plus 3 oldest To-read items. Skip spaced-repetition math; random plus oldest is enough. Effort: low-medium.
7. Export: nightly or on-demand Markdown/JSON dump. Omnivore and Pocket both vanished; this is the insurance. Effort: low.
8. AI summary: optional "Summarise" button on an item, never automatic (Eightify/NoteGPT pattern is on demand). Effort: medium; defer.

### 4.3 Job-capture shortcut

1. `Alt+J` saves the current job page to the jobs Inbox with `source = "added by me"` and `vetted = true`. No competitor offers a default hotkey (only a 3rd-party extension does), so this is differentiating. Effort: low-medium. Value: high.
2. Parse: company, title, location, URL from page metadata (JSON-LD `JobPosting` when present; fall back to document title and URL). On LinkedIn/Indeed/Wellfound, only grab the visible title and company; no scraping beyond what is on screen.
3. Toast shows what was saved plus a Fix link to edit fields; save first, edit after (Huntr's stage-at-save idea: default stage = Inbox).
4. Dedupe by canonical URL and company+title.
5. Keep this separate from the existing automation inbox with a visible "added by me" tag so you can sort vetted from scraped.

### 4.4 To-do (keep minimal)

1. One flat list: text, optional due date, done checkbox. No projects, tags, priorities. Effort: low.
2. Quick add: `Alt+T` opens a one-line input from any page (same chip pattern as the note box). Optional.
3. Show open to-dos on the Command center home beside "due from you". Effort: low.
4. Do not sync with To-read; convert a To-read item into a to-do only by an explicit button.

### 4.5 Shortcut map (4 suggested_key defaults max)

| Command | Default | Notes |
|---|---|---|
| Note at current time (pause) | Alt+N | Matches YouTube note-taker convention |
| Save to To-read | Alt+R | Same as Reader |
| Save job (added by me) | Alt+J | Job boards |
| Quick to-do | unset | User assigns at chrome://extensions/shortcuts; keeps defaults at 3 |

Check conflicts on install with `chrome.commands.getAll()` and show one inline hint if any are unbound. Avoid plain-letter global keys on YouTube.

## 5. Ranked build order (value/effort)

1. Change nudge trigger and add Esc dismiss + auto-fade (4.1 items 1-3). Hours.
2. `Alt+R` save to To-read with undo toast (4.2.1) plus unified `items` model (4.2.3).
3. `Alt+J` job save (4.3).
4. Promote on note/done (4.2.4) and triage page (4.2.5).
5. Nudge back-off and settings (4.1.4); export (4.2.7).
6. Minimal to-do (4.4); weekly resurfacing (4.2.6).

## 6. Sources

- Omnivore shutdown: https://heise.de/-9998733, https://techcrunch.com/2024/10/29/elevenlabs-has-hired-the-team-behind-omnivore-a-reader-app/
- Pocket shutdown: https://support.mozilla.org/en-US/kb/future-of-pocket
- Readwise Reader docs: https://docs.readwise.io/reader/docs/faqs/navigation
- Readwise review: https://docs.readwise.io/readwise/docs/faqs/reviewing-highlights
- chrome.commands: https://developer.chrome.com/docs/extensions/reference/api/commands
- YouTube shortcuts: https://support.google.com/youtube/answer/7631406
- YouTube note extensions: https://addons.mozilla.org/firefox/addon/video-notes-for-youtube/, https://addons.mozilla.org/firefox/addon/nattynote/
- Raindrop shortcuts: https://help.raindrop.io/shortcuts
- Toast accessibility: https://adrianroselli.com/2020/01/defining-toast-messages.html, https://ux.redhat.com/patterns/alert/accessibility/
- Recall: https://addons.mozilla.org/en-US/firefox/addon/getrecall/
- Teal / Huntr: https://help.tealhq.com/en/articles/9524956-bookmarking-jobs-with-the-teal-chrome-extension, https://help.huntr.co/en/articles/9859408-the-huntr-chrome-extension
