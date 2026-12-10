import type { ReactNode } from "react";
import { Count } from "./count";

/** The one section heading: title, optional mono count, optional actions at the right. */
export function SectionHeading({ id, title, count, children }: { id?: string; title: ReactNode; count?: number; children?: ReactNode }) {
  return (
    <div className="sh">
      <h2 id={id} className="sh-title">{title}</h2>
      {count != null && <span className="mono sh-count"><Count value={count} /></span>}
      {children && <div className="sh-actions">{children}</div>}
    </div>
  );
}
