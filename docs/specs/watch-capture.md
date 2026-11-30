# Spec: Watch capture (hub extension)

Status: ready-for-agent
Builds on docs/specs/watch-notes.md (the `/watch` page, `watch_items`, notes drawer, timestamp links). Source: docs/research/hub-v2-grill.md, "Settled" → Watch. Prior art: resurface's MV3 extension (`C:\Users\Adarsh\resurface\extension`: content script, background worker, retry queue, popup), which is Adarsh's own code and may be copied.

## Problem Statement

Taking notes on a video today means leaving it: copy the link, paste it into /watch, open the drawer, type, and look up the time by hand. Fullscreen YouTube has no way to jot a thought at all. Articles and other pages can't be saved to Watch notes.

## Solution

A hub Chrome extension (MV3) that writes to Watch notes.

- **YouTube note box:** on any YouTube watch page, `Alt+N` or a small note button on the player opens a box over the video, in fullscreen too. It pauses the video and pre-fills the current time (`12:34 `). Enter appends the line to that video's notes in the hub and resumes playback; Esc cancels and resumes. The video is saved to Watch notes on the first note if it isn't there yet.
- **Side panel:** the toolbar icon opens Chrome's side panel for the current tab. It shows the tab's Watch item (or a Save button), its notes in the same list-aware editor as the hub with autosave, and a link to open it in /watch. Works on YouTube, X posts and any other page.
- **Any-URL capture:** pages that aren't YouTube or X save as a new `page` source type (title, site name, og:image, canonical URL). Text selected on the page when saving is appended to the notes as a `> ` quote. /watch gains a Pages filter (All / YouTube / X / Pages).
- **Auth:** a scoped extension token. /watch has a small "Extension" settings link: create a token (shown once, stored hashed, revocable). The extension stores it in `chrome.storage.local` and sends it as a bearer token to `/api/ext/*`, which can only read and write Watch items and notes.
- **Reliability:** failed writes queue in `chrome.storage.local` and retry with backoff (resurface's pattern). The side panel shows "Saved" / "Queued (n)" / "Token missing or revoked".

## User Stories

1. As Adarsh, I want `Alt+N` on a YouTube video to open a note box over the player, even in fullscreen, so that I can jot a thought without leaving the video.
2. As Adarsh, I want the video to pause while I type and resume when I press Enter or Esc, so that I don't miss anything.
3. As Adarsh, I want the box pre-filled with the current time, so that every note links back to its moment.
4. As Adarsh, I want the first note to save the video to Watch notes automatically, so that I never paste links by hand.
5. As Adarsh, I want a small note button on the player too, so that I can use the mouse.
6. As Adarsh, I want the side panel to show the current tab's notes with the same list help as the hub, so that I can write longer notes beside the page.
7. As Adarsh, I want a Save button in the side panel for any page, so that articles and docs get notes too.
8. As Adarsh, I want selected text added as a quote when I save a page, so that I keep the line that made me save it.
9. As Adarsh, I want saved pages to show in /watch with a Pages filter, so that everything I note lives in one place.
10. As Adarsh, I want saving the same page or video twice to open the existing item, so that there are no duplicates.
11. As Adarsh, I want notes written in the extension to show in /watch within seconds, and edits made in /watch to show in the side panel when I focus it, so that both stay in sync.
12. As Adarsh, I want to create and revoke the extension's token from the hub, so that a lost laptop can't write to my hub.
13. As Adarsh, I want failed saves queued and retried, with the queue count visible, so that a flaky connection never loses a note.
14. As Adarsh, I want the extension to look like the hub, so that it feels like one product.

## Implementation Decisions

**Location and build**
- New pnpm workspace package `extension/` at the repo root: MV3, TypeScript, built with esbuild to `extension/dist`, loaded unpacked. Copy resurface's build script, retry queue and YouTube page helpers; drop its topics, popup and digest code.
- Entry points: `background.ts` (service worker: API client, retry queue, side panel wiring), `youtube.ts` (content script on `www.youtube.com/watch*`: player button, note box), `panel.ts` + `panel.html` (side panel), `selection.ts` (injected on save to read the selected text via `chrome.scripting`).
- Permissions: `storage`, `sidePanel`, `activeTab`, `scripting`, `alarms`, `tabs`; host access is optional and requested only for the hub origin, which is entered once in the panel's Settings with the token (the production URL isn't recorded in the repo, and this also covers localhost).
- Styling: the extension imports `design/tokens.css` at build time; no raw hex or px. The note box sits inside the YouTube player element so it stays visible in fullscreen.

**Hub API (`site/src/app/api/ext/`)**
- `POST /api/ext/items` `{url, title?, author?, selection?}` → find or create the Watch item (duplicate check by canonical key), appending a quote if `selection` is set. Returns the item (id, notes, rev).
- `GET /api/ext/items?url=` → the item for a URL, or 404.
- `POST /api/ext/items/:id/append` `{line}` → appends a line to the notes server-side (no rev needed, so the note box can't conflict).
- `POST /api/ext/items/:id/notes` `{text, base_rev}` → the existing `save_watch_notes` compare-and-set.
- Every route checks `Authorization: Bearer <token>` against `extension_tokens` (sha-256 hash, not revoked), runs with a server role limited to these writes, and answers CORS only for `chrome-extension://<id>` (id from env).
- Every write logs a `Watch` action event if the action-events table exists by then; otherwise skip (the today spec adds it).

**Schema (one migration)**
- `watch_items.source_type` check gains `page`; add `site_name` (nullable).
- `extension_tokens`: `id`, `name`, `token_hash` (unique), `created_at`, `last_used_at`, `revoked_at`. RLS owner-only; the API reads it with the service role.
- An `append_watch_note(id, line)` function: appends under a row lock and bumps `rev`, so realtime still syncs the hub drawer.

**Link handling**
- The existing normaliser gets a `page` fallback: any http(s) URL that isn't YouTube or X, with tracking params stripped. Private-network hosts stay refused (capture safety rules).
- Page metadata comes from the tab itself (the extension reads `document.title`, `og:title`, `og:site_name`, `og:image`, canonical link), not a server fetch, so paywalled and signed-in pages work.

**Pure modules (tested)**
- `extension/src/timecode.ts`: `formatTime(seconds)` → `m:ss` / `h:mm:ss`, matching the hub's timestamp linkifier.
- `extension/src/queue.ts`: enqueue, next retry time with backoff, drop after success; storage injected.
- `site/src/lib/watch/`: `acceptLink` accepts `page`; `appendLine(notes, line)` and `quoteBlock(selection)`.
- `site/src/lib/ext-token.ts`: `hashToken`, `newToken` (32 random bytes, base64url).

**Hub UI**
- /watch: Pages filter chip, page cards (og:image or a neutral placeholder with a globe icon, site name as author).
- /watch "Extension" link → a small sheet: create token (shown once with a copy button), list tokens with last used and Revoke.
- DESIGN.md gets a short "Hub extension" section (note box, side panel).

## Testing Decisions

- Vitest: `formatTime` (edges: 59, 60, 3599, 3600), queue backoff and ordering, `acceptLink` for pages (tracking params, private hosts refused), `appendLine` / `quoteBlock`, token hash round-trip.
- API routes: one test per route for the token check (missing, wrong, revoked → 401) using the route handlers directly with a stubbed DB.
- By hand: load unpacked, note a fullscreen YouTube video three times, check /watch shows three timestamped lines that link to the right moments; save an article with a selection; revoke the token and see the panel say so; go offline, note, come back online and see the queue drain.

## Out of Scope

- "Save job" button on LinkedIn and job pages (jobs-pipeline spec; the extension is built so a second content script can be added).
- Notes on X posts from inside the X page (use the side panel).
- Transcripts, AI summaries, highlights beyond one selection quote.
- Chrome Web Store publishing; other browsers.
- Realtime inside the side panel (it refetches on focus and after saves).

## Further Notes

- Grill answers: note box = hotkey, pause, time pre-filled, Enter appends and resumes; other pages = new `page` type in Watch; auth = scoped token pasted once.
- Watch notes slice D (slop check, push to main, check on Vercel) is still open; do it before or with slice E here.
- Bump the top-bar version tag when this ships.

## Progress

- [x] **A. Token and API**: migration (`page` type, `site_name`, `extension_tokens`, `append_watch_note`), token helpers + tests, `/api/ext/*` routes with token check and CORS + tests, Extension sheet on /watch.
- [x] **B. Extension shell**: `extension/` package, build, manifest, background API client, retry queue + tests, options for token, side panel showing the tab's item with Save.
- [x] **C. YouTube note box**: player button, `Alt+N`, pause, time pre-fill, append, resume, fullscreen; auto-save video on first note.
- [x] **D. Side panel notes + pages**: list-aware editor with autosave and compare-and-set, page capture with selection quote, Pages filter and page cards in /watch.
- [ ] **E. Ship**: DESIGN.md section, slop check, version bump, by-hand checks above, Watch notes slice D.
