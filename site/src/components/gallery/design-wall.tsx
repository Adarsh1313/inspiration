import { AddRef } from "@/components/add-ref";
import { InfoFlow } from "@/components/info-flow";
import { PageHeader } from "@/components/page-header";
import { TipCarousel } from "@/components/tip-carousel";
import type { Shelf } from "@hub/capture";
import { readGalleryCards } from "@/lib/cards-store";
import { applyFilters, byPinnedThenNewest, isFiltered, parseFilters, shelfCounts, toSearchParams, topTags, visibleCards } from "@/lib/gallery";
import { serverClient } from "@/lib/supabase";
import { CardWall } from "./card-wall";
import { FilterBar, SearchBox } from "./filter-bar";
import { ShelfChips } from "./shelf-chips";

/** /design and /design/[shelf]: one wall, the shelf being a selected chip. */
export async function DesignWall({ shelf, params }: { shelf?: Shelf; params: Record<string, string | string[] | undefined> }) {
  const filters = parseFilters(toSearchParams(params));
  const all = await readGalleryCards(await serverClient()).catch(() => null);
  const scope = all ? (shelf ? all.filter((c) => c.shelf === shelf) : all) : [];
  const base = visibleCards(scope, filters.archived);
  const cards = applyFilters(scope, filters).sort(byPinnedThenNewest);
  const path = shelf ? `/design/${shelf}` : "/design";

  return (
    <div className="layout-feed">
      <PageHeader
        title="Design"
        info={<InfoFlow page="design" label="Design" />}
        primary={<AddRef />}
        toolbar={
          <>
            {all && <ShelfChips counts={shelfCounts(all)} current={shelf} />}
            <div className="ph-end">
              <SearchBox basePath={path} filters={filters} />
              {all && <FilterBar basePath={path} filters={filters} tags={topTags(base, filters.tags, 40)} archivedCount={scope.filter((c) => c.status === "archived").length} />}
            </div>
          </>
        }
      />
      {!all && <p className="error" role="alert">Could not load the library. Check the connection and refresh.</p>}
      {all && cards.length === 0 && (
        <p className="empty">{isFiltered(filters) ? "Nothing matches these filters." : filters.archived ? "No archived cards." : shelf ? "Nothing on this shelf yet." : "Nothing saved yet. Press Add and paste a link."}</p>
      )}
      <CardWall cards={cards} />
      <TipCarousel area="design" />
    </div>
  );
}
