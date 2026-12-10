import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignWall } from "@/components/gallery/design-wall";
import { isShelf } from "@/lib/gallery";
import { SHELF_LABEL } from "@/lib/source-labels";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ shelf: string }> }): Promise<Metadata> {
  const { shelf } = await params;
  return { title: isShelf(shelf) ? SHELF_LABEL[shelf] : "Design" };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ shelf: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { shelf } = await params;
  if (!isShelf(shelf)) notFound();
  return <DesignWall shelf={shelf} params={await searchParams} />;
}
