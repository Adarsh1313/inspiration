import { CumFunnel, FunnelLine } from "@/components/jobs/funnel-view";
import { CheckNow, FlowStrip } from "@/components/jobs/cold-email-head";
import { ago } from "@/lib/format";
import { HomeButton, JobsTabs } from "@/components/jobs/jobs-nav";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { HomeHeader } from "@/components/page-home";
import { readJobTabCounts } from "@/lib/counts";
import { cumulativeFunnel, type FunnelWindow } from "@/lib/jobs/funnel";
import { readCumulative, readHome } from "@/lib/jobs/store";
import { JOB_TABS, readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { serverClient } from "@/lib/supabase";

/** Home: header (title, lede, Settings), then the full funnel. Subpage (board 2): Home button, breadcrumb, tab pills with counts, funnel + range + Settings on one row. */
export async function JobsTop({ current, title, lede, window, windowParam, settingsOpen = false, funnel = true, checkedAt = null }: { current: JobTabKey | "home"; title: string; lede: string; window: FunnelWindow; windowParam?: string | null; settingsOpen?: boolean; funnel?: boolean; checkedAt?: string | null }) {
  const db = await serverClient();
  const now = new Date();
  const [home, resumeRow, paused, cum, counts] = await Promise.all([
    readHome(db, now).catch(() => null),
    db.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
    readPaused(db).catch(() => [] as JobTabKey[]),
    funnel ? readCumulative(db).catch(() => null) : Promise.resolve(null),
    readJobTabCounts(db, now),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const settings = <SettingsDrawer page="jobs" resume={resume} runs={home?.runs ?? []} sources={home?.sources ?? []} paused={paused} openOnLoad={settingsOpen} />;
  const steps = cum ? cumulativeFunnel(cum, window, now) : null;
  if (current === "home") {
    return (
      <>
        <HomeHeader title={title} lede={lede} right={settings} />
        {steps && <CumFunnel steps={steps} window={window} />}
      </>
    );
  }
  if (current === "email") {
    return (
      <div className="jsub">
        <div className="chead">
          <HomeButton window={windowParam} />
          <h1 className="page-title">Cold email</h1>
          <span className="hint">{checkedAt ? `Checked ${ago(checkedAt, now)}` : "Not checked yet"}</span>
          <CheckNow />
          {settings}
        </div>
        <FlowStrip />
      </div>
    );
  }
  const label = JOB_TABS.find((t) => t.key === current)!.label;
  return (
    <div className="jsub">
      <div className="jsub-top">
        <HomeButton window={windowParam} />
        <span className="hint">Jobs ›</span>
        <h1 className="page-title">{label}</h1>
      </div>
      <div className="jsub-row">
        <JobsTabs current={current} paused={paused} counts={counts} window={windowParam} />
        <div className="jsub-right">
          {steps && <FunnelLine steps={steps} window={window} tab={current} />}
          {settings}
        </div>
      </div>
    </div>
  );
}
