import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CumFunnel, TodayList } from "@/components/jobs/funnel-view";
import { LinkPaste } from "@/components/jobs/link-paste";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { cumulativeFunnel, foundLine, parseWindow, todayTasks } from "@/lib/jobs/funnel";
import { readCumulative, readHome } from "@/lib/jobs/store";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

/** Old links used ?tab=…; send them to the page that replaced each tab. */
const OLD_TABS: Record<string, string> = { inbox: "/jobs/review", pipeline: "/jobs/stage/shortlisted", companies: "/jobs/companies", saved: "/jobs/saved", runs: "/jobs?settings=1" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (typeof sp.tab === "string" && OLD_TABS[sp.tab]) redirect(OLD_TABS[sp.tab]);
  if (sp.status) redirect("/jobs/saved");
  const supabase = await serverClient();
  const now = new Date();
  const window = parseWindow(sp.window);
  const [home, cum, resumeRow] = await Promise.all([
    readHome(supabase, now).catch(() => null),
    readCumulative(supabase).catch(() => null),
    supabase.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const last = home?.lastRunAt ? new Date(home.lastRunAt).toLocaleString("en-IN", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "never";
  return (
    <>
      <div className="watch-head">
        <PageHeader title="Jobs" lede={home ? `${foundLine(home.funnel)} · last run ${last}` : "Could not load the pipeline."} />
        <SettingsDrawer page="jobs" resume={resume} runs={home?.runs ?? []} sources={home?.sources ?? []} openOnLoad={sp.settings === "1"} />
      </div>
      {cum && <CumFunnel steps={cumulativeFunnel(cum, window, now)} window={window} />}
      {home && <TodayList tasks={todayTasks(home.funnel)} />}
      <LinkPaste />
    </>
  );
}
