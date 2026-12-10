import type { Metadata } from "next";
import { AddRef } from "@/components/add-ref";
import { InfoFlow } from "@/components/info-flow";
import { FilterBar, SearchBox } from "@/components/gallery/filter-bar";
import { ShelfChips } from "@/components/gallery/shelf-chips";
import { ShelfSection } from "@/components/gallery/shelf-section";
import { readGalleryCards } from "@/lib/cards-store";
import { applyFilters, groupByShelf, isFiltered, parseFilters, shelfCounts, toSearchParams, topTags, visibleCards } from "@/lib/gallery";
import { serverClient } from "@/lib/supabase";

export const metadata: Metadata = { title: "Design" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseFilters(toSearchParams(await searchParams));
  const all = await readGalleryCards(await serverClient()).catch(() => null);
  const base = all ? visibleCards(all, filters.archived) : [];
  const cards = all ? applyFilters(all, filters) : [];

  return (
    <>
      <header className="dhead">
        <div className="dhead-title">
          <h1 className="page-title">Design <InfoFlow page="design" label="Design" /></h1>
          <p className="lede">References worth stealing from: previews first, details on hover.</p>
        </div>
        <SearchBox basePath="/design" filters={filters} />
        {all && <FilterBar basePath="/design" filters={filters} tags={topTags(base, filters.tags, 40)} archivedCount={all.filter((c) => c.status === "archived").length} />}
      </header>
      <AddRef />
      {all && <ShelfChips counts={shelfCounts(all)} />}

      {!all && <p className="error" role="alert">Could not load the library. Check the connection and refresh.</p>}
      {all && cards.length === 0 && (
        <div className="placeholder">{isFiltered(filters) ? "Nothing matches these filters." : filters.archived ? "No archived cards." : "Nothing saved yet. Paste a link above."}</div>
      )}
      {all && groupByShelf(all, cards, filters.archived).map((g, i) => <ShelfSection key={g.shelf} group={g} firstShelf={i === 0} />)}
    </>
  );
}
