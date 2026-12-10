"use client";

import { useEffect } from "react";

/** j / k move between [data-row] rows; Enter then opens the focused one. Pages with their own keys mark [data-own-keys]. */
export function RowKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if ((e.key !== "j" && e.key !== "k") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable || document.querySelector("[data-own-keys], dialog[open]")) return;
      const rows = [...document.querySelectorAll<HTMLElement>("[data-row]")].filter((r) => r.offsetParent);
      if (!rows.length) return;
      const at = rows.findIndex((r) => r.contains(document.activeElement));
      const next = rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + (e.key === "j" ? 1 : -1)))];
      const target = next.matches("a, button, summary") ? next : next.querySelector<HTMLElement>("a, summary, button");
      target?.focus();
      next.scrollIntoView({ block: "nearest" });
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
