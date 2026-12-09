"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ListFilter, Search, X } from "lucide-react";
import { MOOD_BUCKETS, MOOD_KEYS, NO_FILTERS, SOURCE_FILTERS, buildQuery, sameRange, type Filters } from "@/lib/gallery";
import { SOURCE_FILTER_LABEL } from "@/lib/source-labels";
import { capitalise } from "@/lib/format";

type Props = { basePath: string; filters: Filters; tags: string[]; archivedCount: number };

/** Search box: "/" focuses it, Enter or a pause applies it to the URL. */
export function SearchBox({ basePath, filters }: { basePath: string; filters: Filters }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(filters.q ?? "");
  useEffect(() => setQ(filters.q ?? ""), [filters.q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (q.trim() === (filters.q ?? "")) return;
    const t = setTimeout(() => router.replace(`${basePath}${buildQuery({ ...filters, q: q.trim() || undefined })}`, { scroll: false }), 300);
    return () => clearTimeout(t);
  }, [q, filters, basePath, router]);
  return (
    <label className="dsearch">
      <Search size={16} strokeWidth={1.5} aria-hidden />
      <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the library" />
      <kbd className="key">/</kbd>
    </label>
  );
}

/** Filter button with a closed-by-default popover, then the active filters as removable chips. Filters live in the URL. */
export function FilterBar({ basePath, filters, tags, archivedCount }: Props) {
  const to = (next: Filters) => `${basePath}${buildQuery(next)}`;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [tagQ, setTagQ] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const moodKeys = MOOD_KEYS.filter((k) => filters.mood[k]);
  const count = (filters.source ? 1 : 0) + filters.tags.length + moodKeys.length + (filters.archived ? 1 : 0);
  const chip = (on: boolean) => (on ? "chip chip-btn" : "chip chip-btn chip-idle");
  const shownTags = tags.filter((t) => t.includes(tagQ.trim().toLowerCase()));

  return (
    <>
      <div className="dfilter" ref={root}>
        <button type="button" className="btn dfilter-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <ListFilter size={16} strokeWidth={1.5} aria-hidden /> Filter{count > 0 && <span className="mono"> {count}</span>}
        </button>
        {open && (
          <div className="dfilter-pop" role="dialog" aria-label="Filter the library">
            <section>
              <h3 className="filter-h">Source</h3>
              <div className="filter-row">
                <Link replace scroll={false} href={to({ ...filters, source: undefined })} className={chip(!filters.source)}>All</Link>
                {SOURCE_FILTERS.map((s) => (
                  <Link key={s} replace scroll={false} href={to({ ...filters, source: filters.source === s ? undefined : s })} className={chip(filters.source === s)}>{SOURCE_FILTER_LABEL[s]}</Link>
                ))}
              </div>
            </section>
            <section>
              <h3 className="filter-h">Tags</h3>
              <input className="input" value={tagQ} onChange={(e) => setTagQ(e.target.value)} placeholder="Type to find a tag…" aria-label="Find a tag" />
              <div className="filter-row">
                {shownTags.map((t) => {
                  const on = filters.tags.includes(t);
                  return (
                    <Link key={t} replace scroll={false} href={to({ ...filters, tags: on ? filters.tags.filter((x) => x !== t) : [...filters.tags, t] })} className={chip(on)}>{t}</Link>
                  );
                })}
                {shownTags.length === 0 && <span className="hint">No tag matches.</span>}
              </div>
            </section>
            <section>
              <h3 className="filter-h">Mood</h3>
              {MOOD_KEYS.map((key) => (
                <div key={key} className="filter-line">
                  <span className="filter-label mono">{capitalise(key)}</span>
                  <div className="filter-row">
                    <Link replace scroll={false} href={to({ ...filters, mood: Object.fromEntries(Object.entries(filters.mood).filter(([k]) => k !== key)) })} className={chip(!filters.mood[key])}>Any</Link>
                    {MOOD_BUCKETS.map((b) => (
                      <Link key={b.label} replace scroll={false} href={to({ ...filters, mood: { ...filters.mood, [key]: { ...b.range } } })} className={chip(sameRange(filters.mood[key], b.range))}>{b.label}</Link>
                    ))}
                  </div>
                </div>
              ))}
            </section>
            <Link replace scroll={false} href={to({ ...filters, archived: !filters.archived })} className="dfilter-check">
              <input type="checkbox" checked={filters.archived} readOnly tabIndex={-1} aria-hidden /> Show archived{archivedCount ? ` · ${archivedCount}` : ""}
            </Link>
          </div>
        )}
      </div>
      {count > 0 || filters.q ? (
        <div className="dchips" aria-label="Active filters">
          {filters.q && <Link replace scroll={false} href={to({ ...filters, q: undefined })} className="chip chip-btn">“{filters.q}” <X size={12} aria-label="Remove" /></Link>}
          {filters.source && <Link replace scroll={false} href={to({ ...filters, source: undefined })} className="chip chip-btn">{SOURCE_FILTER_LABEL[filters.source]} <X size={12} aria-label="Remove" /></Link>}
          {filters.tags.map((t) => <Link key={t} replace scroll={false} href={to({ ...filters, tags: filters.tags.filter((x) => x !== t) })} className="chip chip-btn">{t} <X size={12} aria-label="Remove" /></Link>)}
          {moodKeys.map((k) => <Link key={k} replace scroll={false} href={to({ ...filters, mood: Object.fromEntries(Object.entries(filters.mood).filter(([m]) => m !== k)) })} className="chip chip-btn">{capitalise(k)} {filters.mood[k]!.min}-{filters.mood[k]!.max} <X size={12} aria-label="Remove" /></Link>)}
          {filters.archived && <Link replace scroll={false} href={to({ ...filters, archived: false })} className="chip chip-btn">Archived <X size={12} aria-label="Remove" /></Link>}
          <Link replace scroll={false} href={to(NO_FILTERS)} className="link filter-clear">Clear</Link>
        </div>
      ) : null}
    </>
  );
}
