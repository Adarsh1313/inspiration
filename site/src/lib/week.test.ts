import { describe, expect, it } from "vitest";
import { buildWeek, weekStart } from "./week";
import type { Outreach } from "./outreach";

// Wed 2 Dec 2026, 10:00 IST
const now = new Date("2026-12-02T04:30:00Z");

const mail = (o: Partial<Outreach>): Outreach => ({
  id: "o1", tracker_id: "t", recipient: "a@x.com", recipient_name: "Asha", company: "X", subject: "Hi", thread_id: null,
  sent_at: "2026-11-28T04:30:00Z", first_open_at: "2026-11-28T05:00:00Z", last_activity_at: null, opens: 1,
  replied: false, bounced: false, job_id: "j1", contact_id: null, nudge_status: "none", ...o,
});
const empty = { outreach: [], approved: [], draftsWaiting: 0, issueDrafts: 0 };

describe("week strip", () => {
  it("starts on Monday in IST, also late Sunday night UTC", () => {
    expect(weekStart(now)).toBe("2026-11-30");
    expect(weekStart(new Date("2026-12-06T20:00:00Z"))).toBe("2026-12-07"); // Mon 7 Dec 01:30 IST
  });

  it("puts find-jobs on Wednesday and Friday only, brief every day", () => {
    const days = buildWeek(empty, now);
    expect(days.map((d) => d.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(days.filter((d) => d.events.some((e) => e.title === "Find jobs")).map((d) => d.label)).toEqual(["Wed", "Fri"]);
    expect(days.every((d) => d.events.some((e) => e.title === "Morning brief"))).toBe(true);
    expect(days[2].isToday).toBe(true);
    expect(days[1].isPast).toBe(true);
  });

  it("moves an overdue nudge to today and skips replied or unlinked threads", () => {
    const days = buildWeek({ ...empty, outreach: [mail({}), mail({ id: "o2", reply_at: "2026-11-29T04:30:00Z" }), mail({ id: "o3", job_id: null })] }, now);
    const nudges = days.flatMap((d) => d.events.filter((e) => e.id.startsWith("nudge-")));
    expect(nudges.map((e) => e.id)).toEqual(["nudge-o1"]);
    expect(nudges[0].day).toBe("2026-12-02");
  });

  it("shows a future nudge on its due day", () => {
    const days = buildWeek({ ...empty, outreach: [mail({ sent_at: "2026-12-01T04:30:00Z" })] }, now);
    expect(days.find((d) => d.events.some((e) => e.id === "nudge-o1"))?.date).toBe("2026-12-04"); // Tue + 3 business days
  });
});
