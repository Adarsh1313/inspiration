// What each area is for, shown in the Command center's info sheets.
export type AreaInfo = { purpose: string; uses: string[]; auto: string[] };

export const AREA_INFO: Record<string, AreaInfo> = {
  jobs: {
    purpose: "Finds roles that fit, then helps you reach the people behind them.",
    uses: ["Approve or drop new roles in the Inbox", "Send the drafted emails", "Check what each run found"],
    auto: ["Find jobs runs Wed and Fri at 9:00 (and on demand) while the laptop is on", "After a Yes: people, brief and draft"],
  },
  "cold-email": {
    purpose: "Tracks the emails you sent for roles and who needs a nudge.",
    uses: ["Nudge people who opened but did not reply", "See replies"],
    auto: ["The email tracker syncs overnight and links threads to roles"],
  },
  today: {
    purpose: "The morning brief and a calendar of everything the hub did.",
    uses: ["Read past briefs", "See what ran on a given day"],
    auto: ["The brief is built and emailed at 7:15", "Actions log as they happen"],
  },
  projects: {
    purpose: "Daily notes per project, and the way to hand work to Claude.",
    uses: ["Write today's notes", "Send a note to Claude, then approve the issue it drafts", "Approve design picks"],
    auto: ["The projects agent opens PRs from approved issues at 12 am"],
  },
  design: {
    purpose: "Your library of design references.",
    uses: ["Browse and filter references", "Fix health issues"],
    auto: ["Health checks run after captures"],
  },
  watch: { purpose: "Videos and pages saved with notes.", uses: ["Save from the extension", "Add notes at a timestamp"], auto: ["Thumbnails are captured on save"] },
  thoughts: { purpose: "A wall of sticky notes.", uses: ["Capture a thought", "Group notes", "Send a group to Claude"], auto: [] },
  notepad: { purpose: "One running notepad.", uses: ["Jot anything"], auto: ["Syncs between devices"] },
};
