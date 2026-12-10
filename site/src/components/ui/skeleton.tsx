/** Shaped like the page: header, toolbar, then rows (with a side pane) or a wall. */
export function Skeleton({ template = "side" }: { template?: "side" | "feed" | "prose" }) {
  const rows = (
    <div className="skel-rows">
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="skel skel-row" />)}
    </div>
  );
  return (
    <div role="status" aria-label="Loading" className={template === "prose" ? "layout-prose" : undefined}>
      <div className="ph">
        <div className="skel skel-title" />
        <div className="skel skel-line" />
      </div>
      {template === "feed" ? (
        <div className="layout-feed skel-wall">{Array.from({ length: 10 }, (_, i) => <div key={i} className="skel skel-card" />)}</div>
      ) : template === "side" ? (
        <div className="layout-side">{rows}<div className="skel skel-pane" /></div>
      ) : (
        rows
      )}
    </div>
  );
}
