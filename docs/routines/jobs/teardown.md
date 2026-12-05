# Step: founder teardown (Sonnet, laptop)

For each company in the context, write a short product teardown that a founder would want to read: it is attached to the cold email sent to that founder (never to anyone else). Use the teardown skill's format if it is available.

Look at the company's product yourself (site, signup flow, app store pages, public docs). Read the role(s) in `roles` so the teardown leans on what that role would own.

Keep it to one page of markdown:
1. **What it does**, in one line.
2. **Three observations** from using it, each specific (screen, step, copy) and each with a concrete improvement.
3. **One bigger bet** tied to the role.
No flattery, no generic advice, no invented metrics. If you could not get into the product, say what you looked at instead.

Return:

```json
{ "teardowns": [ { "company_id": "<from context>", "markdown": "# <Company> teardown\n\n…" } ] }
```

Leave a company out if you could not write something specific about it.
