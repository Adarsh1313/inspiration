"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

export type TabKey = "inbox" | "pipeline" | "companies" | "runs" | "saved";

const TabContext = createContext<TabKey>("inbox");
/** The jobs tab currently shown, so a hidden panel can ignore keyboard shortcuts. */
export const useJobsTab = () => useContext(TabContext);

type TabDef = { key: TabKey; label: string; count: number | null; panel: ReactNode };

/** Every panel is rendered by the server once; switching tabs only toggles which one shows (no round trip). */
export function JobsTabs({ initial, tabs }: { initial: TabKey; tabs: TabDef[] }) {
  const [tab, setTab] = useState<TabKey>(initial);
  const pick = (k: TabKey) => {
    setTab(k);
    window.history.replaceState(null, "", `/jobs?tab=${k}`);
  };
  return (
    <TabContext.Provider value={tab}>
      <nav className="filter-row jtabs" aria-label="Jobs views">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            className={tab === t.key ? "chip chip-btn" : "chip chip-btn chip-idle"}
            aria-current={tab === t.key ? "page" : undefined}
            onClick={() => pick(t.key)}
          >
            {t.label}
            {t.count !== null ? ` · ${t.count}` : ""}
          </button>
        ))}
      </nav>
      {tabs.map((t) => (
        <div key={t.key} hidden={tab !== t.key}>
          {t.panel}
        </div>
      ))}
    </TabContext.Provider>
  );
}
