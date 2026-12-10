import Link from "next/link";
import { SHELVES, type Shelf } from "@hub/capture";
import { SHELF_LABEL } from "@/lib/source-labels";

/** The shelves, as chips. */
export function ShelfChips({ counts, current }: { counts: Record<Shelf, number>; current?: Shelf }) {
  return (
    <nav className="chips-row" aria-label="Shelves">
      <Link href="/design" className={current ? "chip chip-btn chip-idle" : "chip chip-btn"} aria-current={current ? undefined : "page"}>
        All
      </Link>
      {SHELVES.map((s) => (
        <Link key={s} href={`/design/${s}`} className={current === s ? "chip chip-btn" : "chip chip-btn chip-idle"} aria-current={current === s ? "page" : undefined}>
          {SHELF_LABEL[s]} <span className="mono">{counts[s]}</span>
        </Link>
      ))}
    </nav>
  );
}
