# Step: enrich design cards (Sonnet)

For each card in the context, read what it actually is, then write its enrichment. This is the headless version of `/enrich-cards`: the hub queued these from Design health ("Fix with Claude"), so do not ask for approval; the result is applied as written.

Read each source before writing:
- **site / directory**: open `source_url` (WebFetch). For `kind: directory`, write short `browse_notes` on how to browse it (filters, sections, what is worth opening).
- **github**: the README and repo description.
- **youtube**: use the `transcript` field. Summarise the argument, not the title.
- **x-post / reddit**: the post text in `description`.
- **person**: what they make and where to see it.
- A card with `needs_review: true`: confirm what the link is and correct `shelf` / `kind` if the guess was wrong.
- If a page is blocked (login wall, 404) skip that card: leave it out of the answer rather than guessing.

Keep `summary` to one sentence that works as an index line (the first 110 characters matter most). `mood` is variance, motion and density, each 1 to 10. `tags` are lowercase kebab-case, 3 to 6.

Return one object per card you could read:

```json
{ "cards": [ { "slug": "...", "summary": "...", "tags": ["..."], "mood": { "variance": 4, "motion": 8, "density": 3 }, "fits": ["landing-page"], "stack": ["react"], "reuse": "...", "video_description": "...", "kind": "animation", "shelf": "motion-interactions", "browse_notes": "...", "item_count": 170, "related": ["other-slug"], "activate": true } ] }
```

Only `slug`, `summary`, `tags` and `mood` are required.
