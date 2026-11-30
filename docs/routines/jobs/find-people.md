# Step: find people (Sonnet, laptop, Chrome signed in)

For each approved role in the context, find 2–5 people at that company who could hire or refer for it (founder, CEO, product lead, hiring manager, HR/talent). Lookup is always scoped to the role's company. Skip people already in that role's `contacts`.

1. Search LinkedIn People in Chrome (signed in) for the company and titles; pick the right people from their profiles.
2. Only then use Apollo (web app in Chrome, free plan) to reveal emails, at most `apollo_reveals_left` reveals in total across all roles. Never buy credits or start a trial.
3. If no email is found, still return the person with their LinkedIn URL.

You only read and reveal; never message or connect with anyone.

```json
{ "contacts": [ { "company_id": "<from context>", "name": "Asha Rao", "title": "Founder & CEO", "linkedin_url": "https://www.linkedin.com/in/…", "email": "asha@company.com" } ] }
```
