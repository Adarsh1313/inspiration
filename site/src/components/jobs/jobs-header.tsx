import type { ReactNode } from "react";
import { LinkPaste } from "@/components/jobs/link-paste";
import { SettingsDrawer } from "@/components/jobs/settings-drawer";
import { PageHeader } from "@/components/page-header";
import { Tabs, type Tab } from "@/components/ui/tabs";
import { readJobTabCounts } from "@/lib/counts";
import { readHome } from "@/lib/jobs/store";
import { readPaused, type JobTabKey } from "@/lib/jobs/tabs";
import { serverClient } from "@/lib/supabase";

export type JobsView = "new" | "pipeline" | "history" | "companies" | "saved" | "filter";

const TABS: { key: JobsView; label: string; href: string }[] = [
  { key: "new", label: "Inbox", href: "/jobs" },
  { key: "pipeline", label: "Pipeline", href: "/jobs?tab=pipeline" },
  { key: "history", label: "History", href: "/jobs?tab=history" },
  { key: "companies", label: "Companies", href: "/jobs/companies" },
  { key: "saved", label: "Saved", href: "/jobs/saved" },
  { key: "filter", label: "To be filtered", href: "/jobs?tab=filter" },
];

/** The one header for every Jobs subpage: tabs and the paste-a-link box in the toolbar. */
export async function JobsHeader({ current, lede, window, settingsOpen = false }: { current: JobsView; lede?: ReactNode; window?: string | null; settingsOpen?: boolean }) {
  const db = await serverClient();
  const now = new Date();
  const [home, resumeRow, paused, counts] = await Promise.all([
    readHome(db, now).catch(() => null),
    db.from("hub_settings").select("value").eq("key", "resume").maybeSingle(),
    readPaused(db).catch(() => [] as JobTabKey[]),
    readJobTabCounts(db, now),
  ]);
  const resume = (resumeRow.data?.value as { name: string; uploaded_at: string } | undefined) ?? null;
  const withWindow = (href: string) => (window ? `${href}${href.includes("?") ? "&" : "?"}window=${window}` : href);
  const tabs: Tab[] = TABS
    // The manual-check tab only earns a place while something waits in it.
    .filter((t) => t.key !== "filter" || counts.filter > 0 || current === "filter")
    .map((t) => ({
      ...t,
      href: withWindow(t.href),
      count: t.key === "saved" ? undefined : counts[t.key],
      muted: t.key !== "saved" && paused.includes(t.key) ? "Paused" : undefined,
    }));
  return (
    <PageHeader
      title="Jobs"
      lede={lede}
      actions={<SettingsDrawer page="jobs" resume={resume} runs={home?.runs ?? []} sources={home?.sources ?? []} paused={paused} openOnLoad={settingsOpen} />}
      toolbar={
        <>
          <Tabs items={tabs} current={current} label="Jobs tabs" />
          <div className="ph-end"><LinkPaste /></div>
        </>
      }
    />
  );
}
