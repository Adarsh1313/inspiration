"use client";

import { useRef, useState } from "react";
import { Copy, Puzzle, X } from "lucide-react";
import { createExtensionToken, listExtensionTokens, revokeExtensionToken, type ExtensionToken } from "@/app/(app)/watch/actions";
import { formatDate } from "@/lib/format";

/** Create and revoke the hub extension's tokens. A new token is shown once. */
export function ExtensionSheet() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tokens, setTokens] = useState<ExtensionToken[] | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setFresh(null);
    setError(null);
    dialog.current?.showModal();
    setTokens(await listExtensionTokens());
  }

  async function create() {
    setBusy(true);
    const r = await createExtensionToken("Chrome");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError(null);
    setCopied(false);
    setFresh(r.token);
    setTokens(await listExtensionTokens());
  }

  async function revoke(id: string) {
    const r = await revokeExtensionToken(id);
    if (!r.ok) return setError(r.error);
    setTokens(await listExtensionTokens());
  }

  return (
    <>
      <button type="button" className="link ext-link" onClick={open}>
        <Puzzle size={14} strokeWidth={1.5} aria-hidden /> Extension
      </button>
      <dialog
        ref={dialog}
        className="lightbox ext-sheet"
        aria-labelledby="ext-title"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close() /* a click on the backdrop */}
      >
        <div className="lightbox-body">
          <div className="send-head">
            <h2 id="ext-title">Hub extension</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={14} strokeWidth={1.5} />
            </button>
          </div>
          <p className="send-note">A token lets the Chrome extension read and write Watch notes, nothing else. Paste it into the extension once.</p>

          {fresh ? (
            <div className="ext-fresh">
              <code className="mono ext-token">{fresh}</code>
              <button
                type="button"
                className="btn secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(fresh);
                  setCopied(true);
                }}
              >
                <Copy size={14} strokeWidth={1.5} /> {copied ? "Copied" : "Copy"}
              </button>
              <p className="hint">Shown once. Revoke it here if a device is lost.</p>
            </div>
          ) : (
            <button type="button" className="btn ext-create" onClick={create} disabled={busy}>
              {busy ? "Creating…" : "Create token"}
            </button>
          )}
          {error && <p className="error" role="alert">{error}</p>}

          {tokens && tokens.length > 0 && (
            <ul className="ext-list">
              {tokens.map((t) => (
                <li key={t.id} data-revoked={!!t.revoked_at}>
                  <span>{t.name}</span>
                  <span className="mono ext-meta">
                    made {formatDate(t.created_at)}
                    {t.revoked_at ? " · revoked" : t.last_used_at ? ` · used ${formatDate(t.last_used_at)}` : " · never used"}
                  </span>
                  {!t.revoked_at && (
                    <button type="button" className="link danger" onClick={() => revoke(t.id)}>
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </dialog>
    </>
  );
}
