import type { Metadata } from "next";
import { DesignWall } from "@/components/gallery/design-wall";

export const metadata: Metadata = { title: "Design" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <DesignWall params={await searchParams} />;
}
