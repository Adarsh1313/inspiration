import type { ReactNode } from "react";
import { Breadcrumb, type Crumb } from "./ui/breadcrumb";

type Props = {
  title: ReactNode;
  lede?: ReactNode;
  crumbs?: Crumb[];
  /** Sits beside the title (the "how it works" info button). */
  info?: ReactNode;
  /** At most two icon buttons. */
  actions?: ReactNode;
  /** At most one. */
  primary?: ReactNode;
  /** Tabs, chips, search, secondary actions. */
  toolbar?: ReactNode;
};

/** The one page header: breadcrumb, title row, lede, toolbar. Every page uses it. */
export function PageHeader({ title, lede, crumbs, info, actions, primary, toolbar }: Props) {
  return (
    <header className="ph">
      {crumbs && <Breadcrumb items={crumbs} />}
      <div className="ph-row">
        <h1 className="page-title">{title}</h1>
        {info}
        {(actions || primary) && <div className="ph-actions">{actions}{primary}</div>}
      </div>
      {lede && <p className="lede">{lede}</p>}
      {toolbar && <div className="ph-toolbar">{toolbar}</div>}
    </header>
  );
}
