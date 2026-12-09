import type { ReactNode } from "react";

export function PageHeader({ title, lede, info }: { title: string; lede: string; info?: ReactNode }) {
  return (
    <div className="page-header">
      <h1 className="page-title">{title}{info && <> {info}</>}</h1>
      <p className="lede">{lede}</p>
    </div>
  );
}
