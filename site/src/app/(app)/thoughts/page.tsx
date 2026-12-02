import type { Metadata } from "next";
import { Wall } from "@/components/wall/wall";
import { NOTE_COLUMNS, type WallGroup, type WallNote } from "@/lib/wall/model";
import { noteLights } from "@/lib/wall/lights";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Thoughts" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const supabase = await serverClient();
  const [notes, groups, projects, requests] = await Promise.all([
    supabase.from("notes").select(NOTE_COLUMNS).eq("status", "active").order("created_at"),
    supabase.from("note_groups").select("*").order("created_at"),
    supabase.from("projects").select("id,name").order("position"),
    supabase.from("claude_requests").select("status,created_at,payload").eq("source", "thoughts").order("created_at", { ascending: false }).limit(100),
  ]);

  return <Wall initialNotes={(notes.data ?? []) as WallNote[]} initialGroups={(groups.data ?? []) as WallGroup[]} projects={projects.data ?? []} lights={noteLights((requests.data ?? []) as Parameters<typeof noteLights>[0])} />;
}
