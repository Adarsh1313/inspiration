import type { Metadata } from "next";
import { RunButton } from "@/components/command/run-button";
import { EmailTracker } from "@/components/jobs/email-tracker";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { SectionHeading } from "@/components/ui/section-heading";
import { ALLOWED_EMAIL } from "@/lib/env";
import { ago } from "@/lib/format";
import { byKind, isTestMail, turnOf, type Outreach } from "@/lib/outreach";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Cold email" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await serverClient();
  const [{ data, error }, roles, resumeRow] = await Promise.all([
    supabase.from("outreach_emails").select("*").order("sent_at", { ascending: false }).limit(1000),
    supabase.from("job_postings").select("id,company,role"),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const all = ((data ?? []) as Outreach[]).filter((e) => !isTestMail(e.recipient, ALLOWED_EMAIL));
  const checkedAt = all.reduce<string | null>((m, e) => ((e.reply_checked_at ?? "") > (m ?? "") ? (e.reply_checked_at as string) : m), null);
  const now = new Date();
  const roleOf = Object.fromEntries((roles.data ?? []).map((r) => [r.id as string, `${r.company} · ${r.role}`]));
  const jobs = byKind(all, "job");
  const general = byKind(all, "general");
  const live = jobs.filter((e) => !e.archived_at);
  const count = (turn: string) => live.filter((e) => turnOf(e, now) === turn).length;
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const lede = error ? "Could not load outreach. Reload to try again." : `${live.length} sent · ${count("yours")} waiting on you · ${count("nudge")} to nudge. The hub only saves Gmail drafts; you send.`;

  return (
    <EmailTracker
      rows={jobs}
      general={general}
      roles={roleOf}
      nowIso={now.toISOString()}
      lede={lede}
      actions={<SettingsDrawer page="cold-email" resume={resume} />}
      side={
        <section className="pane" aria-label="Tracking">
          <SectionHeading title="Tracking" />
          <RunButton kind="sync-tracking" label="Check now" last={checkedAt ? `Checked ${ago(checkedAt, now)}` : "Not checked yet"} />
          <RunButton kind="gmail-import" label="Re-import Gmail" last="Reads Sent mail since 1 Dec" />
          <p className="hint">{live.length} sent → {live.filter((e) => e.first_open_at).length} opened → {live.filter((e) => e.reply_at).length} replied</p>
        </section>
      }
    />
  );
}
