// Shown the instant a nav link is clicked, so a slow server render never looks like a dead click.
export default function Loading() {
  return (
    <div className="page-loading" role="status" aria-label="Loading">
      <div className="skel skel-title" />
      <div className="skel skel-line" />
      <div className="skel skel-block" />
    </div>
  );
}
