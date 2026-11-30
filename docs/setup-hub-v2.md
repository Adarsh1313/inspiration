# Hub v2 setup checklist

Everything from Thoughts v2 to Today is built and its migrations (0012–0019) are applied to the `hub` Supabase project. These are the one-time steps that need you (secrets, logins, your machine). Tick them as you go.

## 1. Vercel environment variables (Project → Settings → Environment Variables)

| Name | Value | Used by |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → hub → Settings → API → service_role | extension + agent APIs, cron |
| `GITHUB_TOKEN` | fine-grained PAT: Issues read/write, Pull requests read, only your linked repos | Projects → Approve |
| `CRON_SECRET` | any long random string (`openssl rand -hex 32`) | /api/cron/brief (Vercel sends it automatically) |
| `RESEND_API_KEY` | resend.com → API Keys | morning brief email |
| `BRIEF_TO` | the address the brief goes to | morning brief email |
| `BRIEF_FROM` | optional, e.g. `Hub <brief@your-domain>` (default: Resend's onboarding sender) | morning brief email |
| `HUB_URL` | the hub's https origin | links inside the brief |
| `EXTENSION_ORIGIN` | optional, `chrome-extension://<id>` of the hub extension | locks /api/ext CORS to it |

Then redeploy. Add the same keys to `site/.env.local` for local use.

## 2. Repo-root `.env.local` (laptop)

- `HUB_DATABASE_URL` (hub_worker) and `HUB_S3_*` should already be there from the capture worker.
- `RUNNER_GMAIL_TOOLS`: the Gmail tool names `claude mcp list` shows for your Gmail connector, comma-separated (for drafting and Send now).

## 3. Laptop

- [ ] `pnpm install:commands` (installs `/design-picks` and the updated `/hub-tickets`).
- [ ] `powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1` (runner every minute + Wed/Fri 9:00).
- [ ] Chrome stays signed in to LinkedIn and Apollo; `claude --chrome` works.
- [ ] `pnpm --filter extension build`, then load `extension/dist` unpacked at chrome://extensions.
- [ ] Hub → /watch → Extension → Create token; extension side panel → Settings: hub URL + token.
- [ ] Email-tracker: `npm run build` in its `extension/`, reload it, Settings → Inspiration hub: hub address + an agent token with the `cold-email` scope (hub → /jobs → Settings) → Test hub.

## 4. Data

- [ ] Export the old jobs sheet's tabs as CSV (file names with "reached" for sent rows, "yc" for the YC tab), then `pnpm jobs:import --dry-run <files>` and, if it looks right, without `--dry-run`.
- [ ] Upload your resume on /jobs → Settings.
- [ ] `pnpm seed`, then `/enrich-cards` to clear most of the 24 health issues; `pnpm design:health` again.

## 5. Cloud routines (Claude Code, `/schedule`)

- [ ] **Projects agent**: daily 12:00 am IST, prompt in `docs/routines/projects-agent.md`, GitHub access to your repos.
- [ ] **Action sync**: daily 12:00 am IST, prompt in `docs/routines/action-sync.md`, Gmail connector, secrets `HUB_URL` and `HUB_AGENT_TOKEN` (agent token with `jobs` + `cold-email`).

## 6. Check by hand

Thoughts zoom / resize / multi-select / Send to Claude → approve it on /projects → issue on GitHub. YouTube Alt+N in fullscreen → line in /watch. Find jobs on /jobs → Runs. /today → Build now; then the 7:15 email.

## 7. Tokens: where each one goes (redo after the token fix deploys)

Make each from its button; a new one replaces (revokes) the old one with the same name, and the list shows the last 4 characters so you can match them.

| Token | Make it on | Paste it into |
|---|---|---|
| Chrome (extension) | /watch → Extension → Create token | Hub extension side panel → Settings → Extension token |
| Cloud sync (`jobs`, `cold-email`) | /jobs → Settings → New Cloud sync token | claude.ai/code → Environments → Default → ⋯ → Edit → env var `HUB_AGENT_TOKEN` |
| Email tracker (`cold-email`) | /jobs → Settings → New Email tracker token | Email-tracker extension → Settings → Inspiration hub (hub address + token) → Test hub |

Then revoke any leftover token in the lists that isn't one of these three.
