import type { Metadata } from "next";
import { InfoFlow } from "@/components/info-flow";
import { PageHeader } from "@/components/page-header";
import { PageTools } from "@/components/page-tools";
import { ProjectsBoard } from "@/components/projects/board";
import { readPicks, readProjects, readRequests } from "@/lib/projects/store";
import { ClaudeQueue } from "@/components/projects/claude-queue";
import { serverClient } from "@/lib/supabase";
import { runnerLiveness, type ServerRow } from "@/lib/projects/local";
import { nextLoop, type Loop } from "@/lib/loops/loops";
import type { ProjectExtra } from "@/components/projects/project-actions";

export const metadata: Metadata = { title: "Active projects" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await serverClient();
  const [{ projects, entries }, picks, requests] = await Promise.all([
    readProjects(supabase).catch(() => ({ projects: [], entries: [] })),
    readPicks(supabase).catch(() => []),
    readRequests(supabase).catch(() => []),
  ]);
  const [servers, loops, seen] = await Promise.all([
    supabase.from("project_servers").select("*"),
    supabase.from("loops").select("*").neq("status", "closed"),
    supabase.from("hub_settings").select("value").eq("key", "runner_seen_at").maybeSingle(),
  ]);
  const runner = runnerLiveness((seen.data?.value as string | undefined) ?? null, new Date());
  const byServer = new Map((servers.data ?? []).map((s) => [s.project_id as string, s as ServerRow]));
  const extras: Record<string, ProjectExtra> = {};
  for (const p of projects) extras[p.id] = { server: byServer.get(p.id) ?? null, next: nextLoop((loops.data ?? []) as Loop[], p.id), runner };
  return (
    <>
      <PageHeader title="Active projects" lede="Run, open and see what is next. Ideas are folded under each card." info={<InfoFlow page="projects" label="Projects" />} />
      <ClaudeQueue key={requests.map((r) => `${r.id}${r.status}${r.sent_at}`).join()} initial={requests} projects={projects} />
      <ProjectsBoard initialProjects={projects} initialEntries={entries} initialPicks={picks} extras={extras} requests={requests} />
      <PageTools area="projects" />
    </>
  );
}
