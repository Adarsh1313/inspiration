import { CumFunnel } from "@/components/jobs/funnel-view";
import { JobsNav } from "@/components/jobs/jobs-nav";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { cumulativeFunnel, type FunnelWindow } from "@/lib/jobs/funnel";
import { readCumulative, readHome } from "@/lib/jobs/store";
import { readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { serverClient } from "@/lib/supabase";

/** Header with the Settings button, the Home + tabs strip (not on Home), and the funnel with its window filter. Same on Home and every subpage. */
export async function JobsTop({ current, title, lede, window, windowParam, settingsOpen = false }: { current: JobTabKey | "home"; title: string; lede: string; window: FunnelWindow; windowParam?: string | null; settingsOpen?: boolean }) {
  const db = await serverClient();
  const now = new Date();
  const [home, resumeRow, paused, cum] = await Promise.all([
    readHome(db, now).catch(() => null),
    db.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
    readPaused(db).catch(() => [] as JobTabKey[]),
    readCumulative(db).catch(() => null),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  return (
    <>
      <div className="watch-head">
        <PageHeader title={title} lede={lede} />
        <SettingsDrawer page="jobs" resume={resume} runs={home?.runs ?? []} sources={home?.sources ?? []} paused={paused} openOnLoad={settingsOpen} />
      </div>
      <div className="jshell-head">
        {current === "home" ? <span /> : <JobsNav current={current} paused={paused} window={windowParam} />}
        {cum && <CumFunnel steps={cumulativeFunnel(cum, window, now)} window={window} tab={current === "home" ? undefined : current} />}
      </div>
    </>
  );
}
