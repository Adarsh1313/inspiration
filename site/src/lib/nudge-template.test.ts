import { describe, expect, it } from "vitest";
import { firstName, renderNudge, subjectTopic, weekdayIST } from "./nudge-template";

describe("renderNudge", () => {
  it("nudge 1 is the user's wording with each variable filled", () => {
    expect(renderNudge(1, { first_name: "Asha", sent_weekday: "Tuesday", role: "Product Designer" })).toBe(
      "Hi Asha,\n\nI know you're busy, so just floating this back to the top of your inbox.\n\nJust a follow-up on my note from Tuesday about the Product Designer role. Would love to connect if there's still a fit for the role on your team.\n\nThanks,\nAdarsh",
    );
  });
  it("nudge 2 names the role and company", () => {
    expect(renderNudge(2, { first_name: "Asha", role: "PM", company: "Kapture" })).toBe(
      "Hi Asha,\n\nOne last nudge on the PM role at Kapture. If the timing's off, no worries at all. Happy to stay in touch.\n\nThanks,\nAdarsh",
    );
    expect(renderNudge(2, { first_name: "Asha", role: "PM" })).toContain("on the PM role. If");
  });
  it("falls back to the general wording when there is no role", () => {
    const t = renderNudge(1, { first_name: "Bharath", sent_weekday: "Monday", subject_topic: "the design system idea" });
    expect(t).toContain("Just a follow-up on my note from Monday about the design system idea.");
    expect(t).not.toContain("role");
    expect(renderNudge(2, { first_name: "B", subject_topic: "the idea" })).toContain("One last nudge on the idea.");
  });
  it("survives missing variables", () => {
    const t = renderNudge(1, {});
    expect(t.startsWith("Hi there,")).toBe(true);
    expect(t).toContain("Just a follow-up on my earlier note. Would love to connect");
  });
});

describe("helpers", () => {
  it("first name from a name or an address", () => {
    expect(firstName("Asha Rao")).toBe("Asha");
    expect(firstName(null, "asha.rao@x.com")).toBe("Asha");
    expect(firstName(null, "hr@x.com")).toBeNull();
    expect(firstName(null, "1234@x.com")).toBeNull();
  });
  it("weekday in IST and a clean subject", () => {
    expect(weekdayIST("2026-12-01T20:00:00Z")).toBe("Wednesday"); // 01:30 IST Wed
    expect(subjectTopic("Re: Fwd: Design idea")).toBe("Design idea");
  });
});
