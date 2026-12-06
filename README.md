# inspiration

*Paste a link. Get a tagged design card your coding agent can actually use.*

> You saved a beautiful hover animation three weeks ago. Now you're asking an AI to build a landing page, and it hands you the same purple gradient as everyone else.

inspiration is my private design-reference library: paste a link, and it becomes a card with a poster, a short clip, tags and a one-line summary that AI coding agents can read.

![The Design page: a paste bar, then a shelf of reference cards with posters](docs/assets/library.png)

*Screenshot uses made-up demo cards, not my real library.*

## Why I built it

My references were everywhere: X posts with animation clips, GitHub repos, Reddit threads, stray bookmarks. I'd find something I loved, and a month later I couldn't find it again.

Agents had it worse. They can't browse my bookmarks or watch a video. So when I asked for design work, they fell back to generic output. Polish skills raised the floor, but they gave no direction.

So I made one place that holds the references, and a small index an agent can read. It picks two or three cards that fit the task, opens only those, and builds from them.

## What it does

- **Paste a link, get a card.** X posts, GitHub repos, YouTube, Reddit and any website. It saves the media and shows a preview before anything is stored.
- **Cards agents can read.** A one-line-per-card `INDEX.md` plus a folder per card, mirrored locally, and a Claude Code skill that shortlists cards and asks before building.
- **Rebuild an animation exactly.** It measures a saved clip, and checks your rebuild against it frame by frame.
- **More than a gallery.** The same private site also holds jobs, cold email, thoughts and a notepad, in one shared layout.

## How it's built

Next.js on Vercel, Supabase (Postgres, private Storage, Auth), and a local Node worker.

- **Two halves:** the site saves a draft instantly; a worker on my laptop downloads media with yt-dlp and ffmpeg and makes the poster and hover clip.
- **Private by default:** one allowed login, robots disallow everything, and machine routes (`llms.txt`, card `.md`, `/api/refs.json`) need a read-only token.
- **No AI bill:** summaries, tags and mood scores come from a Claude Code session (`/enrich-cards`), not an API.
- **Light motion:** hover clips load only on hover, and reduced-motion shows the still poster.

Why each choice: [DECISIONS.md](DECISIONS.md).

## Run it yourself

You need Node, pnpm, and your own Supabase project.

```bash
pnpm install
```

```bash
cp site/.env.example site/.env.local
```

Fill in the Supabase URL, anon key and `ALLOWED_EMAIL`, apply `supabase/migrations/` in order, then:

```bash
pnpm dev
```

<details>
<summary><b>Worker, agent skill and commands</b></summary>

- Worker secrets (`HUB_DATABASE_URL`, `HUB_S3_*`) go in a repo-root `.env.local`. `site/.env.example` lists every variable.
- `pnpm capture:pending` fetches media for queued cards. `pnpm sync` rebuilds the `design-library/` mirror.
- `pnpm install:commands` installs the Claude Code commands (`/add-ref`, `/enrich-cards`, `/design-picks`, `/hub-tickets`). The `design-library` skill lives in `design-library/skill/`.
- `pnpm seed` imports the starter references from `docs/seed-references.md`.
- `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm rebuild frames|render|compare <slug>`.
- The media worker is built and tested on Windows (Task Scheduler scripts in `tools/scripts/`).
- Deeper docs: [PRD](docs/prd.md), [specs](docs/specs/), [design system](design/DESIGN.md).

</details>

---

Every good idea I ever saved is now one paste away from the next thing I build.
