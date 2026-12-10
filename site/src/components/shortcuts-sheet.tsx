"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Keyboard, X } from "lucide-react";
import { SHORTCUTS, goHref } from "@/lib/shortcuts";

/** The shortcuts sheet: an info button in the top bar, and the "?" key from anywhere that is not a text field. */
export function ShortcutsSheet() {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    let gAt = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (gAt && Date.now() - gAt < 1500) {
        gAt = 0;
        const href = goHref(e.key);
        if (href) { e.preventDefault(); dialog.current?.close(); router.push(href); }
        return;
      }
      if (e.key === "g" || e.key === "G") { gAt = Date.now(); return; }
      if (e.key !== "?") return;
      e.preventDefault();
      const d = dialog.current;
      if (d) (d.open ? d.close() : d.showModal());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return (
    <>
      <button type="button" className="icon-btn shortcuts-open" aria-label="Keyboard shortcuts" data-tip="Keyboard shortcuts (?)" onClick={() => dialog.current?.showModal()}>
        <Keyboard size={16} strokeWidth={1.5} />
      </button>
      <dialog ref={dialog} className="lightbox shortcuts" aria-label="Keyboard shortcuts" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="lightbox-body">
          <button type="button" className="icon-btn lightbox-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={16} strokeWidth={1.5} /></button>
          <h2 className="drawer-title">Keyboard shortcuts</h2>
          {SHORTCUTS.map((g) => (
            <section key={g.area} className="shortcuts-group">
              <h3 className="dpicks-label">{g.area}</h3>
              <dl>
                {g.items.map((i) => (
                  <div key={i.does} className="shortcuts-row">
                    <dt>{i.keys.map((k) => <kbd key={k} className="key">{k}</kbd>)}</dt>
                    <dd>{i.does}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
