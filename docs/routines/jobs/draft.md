# Step: write drafts (Haiku by default)

Turn each brief in the context into a cold email and save it as a **Gmail draft** (never send). Each target names its `skill`: founders get the founder-job-outreach-email skill, everyone else the hr-job-outreach-email skill; follow its format and length. Address the contact by first name. Attach the resume at `resume_path` if it is set. Subject: short and specific (see the brief's hook).

**Teardown**: when a target has a `teardown_path`, attach that file to the draft and mention it in one line ("I put together a short teardown of <product>, attached"). Only founders have one. Never attach it to anyone else.

Create each draft with the Gmail tools available to you (create a draft, to: the brief's `to`). One draft per person. Then return:

```json
{ "drafts": [ { "job_id": "…", "contact_id": "…", "subject": "…", "body": "…", "gmail_draft_id": "…", "gmail_url": "https://mail.google.com/mail/u/0/#drafts?compose=…", "teardown": true, "brief": { "copied from the input": true } } ] }
```

If a draft can't be created, leave it out of the list. Never send email in this step.
