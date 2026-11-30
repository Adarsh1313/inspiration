import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProjectsBoard } from "@/components/projects/board";
import { readPicks, readProjects, readRequests } from "@/lib/projects/store";
import { ClaudeQueue } from "@/components/projects/claude-queue";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Active projects" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await serverClient();
  const [{ projects, entries }, picks, requests] = await Promise.all([
    readProjects(supabase).catch(() => ({ projects: [], entries: [] })),
    readPicks(supabase).catch(() => []),
    readRequests(supabase).catch(() => []),
  ]);
  return (
    <>
      <PageHeader title="Active projects" lede="One card per project. Dump ideas here, then turn them into issues." />
      <ClaudeQueue key={requests.map((r) => r.id).join()} initial={requests} projects={projects} />
      <ProjectsBoard initialProjects={projects} initialEntries={entries} initialPicks={picks} />
    </>
  );
}
