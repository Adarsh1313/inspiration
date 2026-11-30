# Step: write drafts (Haiku by default)

Turn each brief in the context into a cold email and save it as a **Gmail draft** (never send). Use the founder-job-outreach-email skill for founders and the hr-job-outreach-email skill for HR, following its format and length. Address the contact by first name. Attach the resume at `resume_path` if it is set. Subject: short and specific (see the brief's hook).

Create each draft with the Gmail tools available to you (create a draft, to: the brief's `to`). Then return:

```json
{ "drafts": [ { "job_id": "…", "contact_id": "…", "subject": "…", "body": "…", "gmail_draft_id": "…", "gmail_url": "https://mail.google.com/mail/u/0/#drafts?compose=…", "brief": { "copied from the input": true } } ] }
```

If a draft can't be created, leave it out of the list. Never send email in this step.
