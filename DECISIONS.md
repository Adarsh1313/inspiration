# Decisions

The choices behind inspiration, one line each. Fuller reasoning: [docs/decisions.md](docs/decisions.md), [PRD](docs/prd.md) and [specs](docs/specs/).

## Capture

- **A draft on Vercel, media on a local worker**, because yt-dlp, ffmpeg and Playwright don't fit serverless limits, and the laptop already has them.
- **Worker runs at logon and every 2 hours, not on Realtime**, because Realtime misses events while the laptop sleeps, and the worker exits at once when there's nothing queued.
- **Worker gets its own limited Postgres role, not the service-role key**, so a leaked laptop credential can't touch everything.
- **Own URL canonicaliser (X, YouTube variants, tracking params stripped) with a unique key**, because duplicates were the first thing I'd hit.
- **Exact host allowlist and an SSRF guard on the paste bar**, because substring host checks match look-alike domains.
- **Draft cards show immediately with "media pending"**, so pasting never feels slow.
- **Hover clips as small H.264 MP4 (6 s, about 1 MB)**, because Safari and iOS play it and it stays cheap.

## Agents

- **A small `INDEX.md` plus one folder per card, mirrored locally**, because an agent reads about 1,500 tokens first, then opens only 2-3 cards.
- **Summaries, tags and mood come from Claude Code (`/enrich-cards`), not an API**, because it costs nothing and I approve them in one table.
- **The skill asks before building**, so my taste decides, not the shortlist.
- **"Exact rebuild" means same timing and choreography in the target project's own colours and type**, never the same pixels.
- **Machine routes need a read-only token**, so agents can read the library without a login session.

## Platform

- **Supabase on the free tier plus Vercel Hobby**, because it's a single-user site and should cost nothing.
- **Email and password for the one allowed login, not magic links**, because Supabase's default email template has no code and custom SMTP wasn't worth it.
- **Private by default: robots disallow all**, because this is a personal library, not a public site.
- **pnpm workspace (site, capture, tools, extension)**, so the site, worker and browser extension share one capture module.

## Design

- **One shell on every page, modelled on Hairline's figures page**, so new pages cost little design time.
- **Geist Serif for headings, Geist Sans for body, Geist Mono for counts**, because they share cap height and baseline.
- **One accent colour, neutral selection**, so the library's cards carry the colour, not the chrome.
- **Light motion only, honouring reduced motion**, and clips load on hover only, to keep LCP under 2.5 s.
- **Components use tokens only (`design/tokens.css`)**, so a theme change is one file.
