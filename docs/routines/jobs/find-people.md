# Step: find people (Sonnet, laptop, Chrome signed in)

For each approved role in the context, find up to 3 relevant people at that company: the founder (always, if there is one), then the hiring manager for this role, then one person close to the role (same team, or its PM or lead). Skip recruiting ops, sales and finance. Lookup is always scoped to the role's company. Skip people already in that role's `contacts`.

1. Search LinkedIn People in Chrome (signed in) for the company and titles; pick the right people from their profiles.
2. Only then use Apollo (web app in Chrome, free plan) to reveal emails, at most `apollo_reveals_left` reveals in total across all roles. Never buy credits or start a trial.
3. If no email is found, still return the person with their LinkedIn URL.

You only read and reveal; never message or connect with anyone.

```json
{ "contacts": [ { "company_id": "<from context>", "name": "Asha Rao", "title": "Founder & CEO", "linkedin_url": "https://www.linkedin.com/in/…", "email": "asha@company.com" } ] }
```
