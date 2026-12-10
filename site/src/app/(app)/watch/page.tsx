import type { Metadata } from "next";
import { WatchBoard } from "@/components/watch/watch-board";
import { serverClient } from "@/lib/supabase";
import { readWatchItems } from "@/lib/watch/store";

export const metadata: Metadata = { title: "Watch notes" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams;
  const items = await readWatchItems(await serverClient()).catch(() => []);
  return <WatchBoard initialItems={items} initialOpenId={typeof item === "string" ? item : null} />;
}
