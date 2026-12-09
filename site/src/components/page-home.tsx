import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import HOW from "@/lib/how-it-works.json";
import { controlKeys } from "@/lib/shortcuts";

type How = { page: string; label: string; purpose: string; you: string[]; hub: string[]; side: string[]; remember: string[] };

/** Title (always the nav label), one lede, and the page's own buttons at the right. */
export function HomeHeader({ title, lede, right, info }: { title: string; lede: string; right?: ReactNode; info?: ReactNode }) {
  return (
    <div className="watch-head">
      <PageHeader title={title} lede={lede} info={info} />
      {right}
    </div>
  );
}

export function StateChip({ paused }: { paused: boolean }) {
  return <span className="chip jtile-state" data-paused={paused}>{paused ? "❚❚ Paused" : "● Working"}</span>;
}

export type HomeTile = { name: string; count?: number | null; note: string; href?: string; paused?: boolean; onSelect?: () => void; active?: boolean };

/** "Go to" tiles: name, live count (kept while paused), one-line note, Working / Paused chip. */
export function HomeTiles({ tiles, label }: { tiles: HomeTile[]; label: string }) {
  return (
    <section aria-label={label} className="jtiles-wrap">
      <h2 className="dpicks-label">Go to</h2>
      <ul className="jtiles">
        {tiles.map((t) => {
          const body = (
            <>
              <span className="jtile-head"><span className="jtile-name">{t.name}</span>{t.count != null && <span className="jtile-count mono">{t.count}</span>}</span>
              <span className="hint">{t.note}</span>
              {t.paused != null && <StateChip paused={t.paused} />}
            </>
          );
          return (
            <li key={t.name}>
              {t.href ? <Link className="jtile" href={t.href} data-paused={!!t.paused}>{body}</Link> : t.onSelect ? <button type="button" className="jtile jtile-btn" aria-pressed={!!t.active} onClick={t.onSelect}>{body}</button> : <div className="jtile" data-paused={!!t.paused}>{body}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The page's keys, shown once. */
export function ShortcutsCard({ area, extra = [] }: { area: string; extra?: { keys: string[]; does: string }[] }) {
  const rows = [...controlKeys(area), ...extra];
  const seen = new Set<string>();
  return (
    <section className="hcard" aria-label="Shortcuts">
      <h2 className="dpicks-label">Shortcuts</h2>
      <dl className="ctl-keys ctl-keys-grid">
        {rows.filter((s) => (seen.has(s.does) ? false : (seen.add(s.does), true))).map((s) => (
          <div key={s.does}>
            <dt>{s.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
            <dd>{s.does}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const Lane = ({ name, tone, steps }: { name: string; tone: "you" | "hub"; steps: string[] }) => (
  <div className="lane" data-tone={tone}>
    <span className="lane-name">{name}</span>
    <ol className="lane-steps">
      {steps.map((s, i) => (
        <li key={s}>{i > 0 && <span className="lane-arrow" aria-hidden>→</span>}<span className="lane-step">{s}</span></li>
      ))}
    </ol>
  </div>
);

/** How it works, drawn open as lanes: You, Hub, Side paths, Remember. */
export function HowLanes({ page }: { page: string }) {
  const h = (HOW as How[]).find((x) => x.page === page);
  if (!h) return null;
  return (
    <section className="hcard hlanes" aria-label="How it works">
      <h2 className="dpicks-label">How it works</h2>
      <Lane name="You" tone="you" steps={h.you} />
      <Lane name="Hub" tone="hub" steps={h.hub} />
      <div className="hlanes-foot">
        <div className="hlanes-side"><strong>Side paths</strong><ul>{h.side.map((s) => <li key={s}>{s}</li>)}</ul></div>
        <div className="hlanes-rem"><strong>Remember</strong><ul>{h.remember.map((s) => <li key={s}>{s}</li>)}</ul></div>
      </div>
    </section>
  );
}

/** Left column: Main action card, Shortcuts, How it works. Right column: Go to tiles. */
export function PageHome({ action, area, how, extraKeys, tiles, tilesLabel }: { action: ReactNode; area: string; how: string; extraKeys?: { keys: string[]; does: string }[]; tiles: HomeTile[]; tilesLabel: string }) {
  return (
    <div className="jhome">
      <div className="jhome-left">
        <section className="hcard hcard-action" aria-label="Main action">
          <h2 className="dpicks-label">Main action</h2>
          {action}
        </section>
        <ShortcutsCard area={area} extra={extraKeys} />
        <HowLanes page={how} />
      </div>
      <HomeTiles tiles={tiles} label={tilesLabel} />
    </div>
  );
}
