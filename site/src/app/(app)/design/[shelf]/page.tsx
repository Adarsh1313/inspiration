import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InfoFlow } from "@/components/info-flow";
import { FilterBar, SearchBox } from "@/components/gallery/filter-bar";
import { ShelfChips } from "@/components/gallery/shelf-chips";
import { CardTile } from "@/components/gallery/card-tile";
import { readGalleryCards } from "@/lib/cards-store";
import { applyFilters, isFiltered, isShelf, parseFilters, shelfCounts, toSearchParams, topTags, visibleCards } from "@/lib/gallery";
import { SHELF_LABEL } from "@/lib/source-labels";
import { serverClient } from "@/lib/supabase";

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

  const filters = parseFilters(toSearchParams(await searchParams));
  const all = await readGalleryCards(await serverClient()).catch(() => null);
  const inShelf = all ? all.filter((c) => c.shelf === shelf) : [];
  const base = visibleCards(inShelf, filters.archived);
  const cards = applyFilters(inShelf, filters);
  const path = `/design/${shelf}`;

  return (
    <>
      <header className="dhead">
        <h1 className="page-title">{SHELF_LABEL[shelf]} <InfoFlow page="design" label="Design" /></h1>
        <SearchBox basePath={path} filters={filters} />
        {all && <FilterBar basePath={path} filters={filters} tags={topTags(base, filters.tags, 40)} archivedCount={inShelf.filter((c) => c.status === "archived").length} />}
      </header>
      {all && <ShelfChips counts={shelfCounts(all)} current={shelf} />}

      {!all && <p className="error" role="alert">Could not load the library. Check the connection and refresh.</p>}
      {all && cards.length === 0 && (
        <div className="placeholder">{isFiltered(filters) ? "Nothing matches these filters." : filters.archived ? "No archived cards on this shelf." : "Nothing on this shelf yet."}</div>
      )}
      <div className="grid dgrid">
        {cards.map((c, i) => <CardTile key={c.slug} card={c} priority={i < 4} />)}
      </div>
    </>
  );
}
