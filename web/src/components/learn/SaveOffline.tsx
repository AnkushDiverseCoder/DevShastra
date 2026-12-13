"use client";

import { CloudDownload } from "lucide-react";
import { useEffect, useState } from "react";

import { savePages, swSupported } from "@/lib/pwa/sw-client";

/**
 * Saves a level's lessons and practice sets on this device so they open without a connection.
 * Shown only once the service worker controls the page (production builds, supporting browsers).
 */
export function SaveOffline({ urls, label }: { urls: string[]; label: string }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!swSupported()) return;
    const update = () => setReady(Boolean(navigator.serviceWorker.controller));
    update();
    navigator.serviceWorker.addEventListener("controllerchange", update);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", update);
  }, []);

  if (!ready || urls.length === 0) return null;

  async function save() {
    setBusy(true);
    setStatus(`Saving 0 of ${urls.length} pages…`);
    const ok = await savePages(urls, (p) => {
      if (!p.done) setStatus(`Saving ${p.saved + p.failed} of ${p.total} pages…`);
      else if (p.failed === 0) setStatus(`Saved ${p.saved} pages. They open on this device without a connection.`);
      else setStatus(`Saved ${p.saved} of ${p.total} pages; ${p.failed} could not be saved. Try again when online.`);
    });
    if (!ok) setStatus("Offline saving is not ready yet. Reload the page and try again.");
    setBusy(false);
  }

  return (
    <div className="mb-8 flex flex-wrap items-center gap-3">
      <button type="button" className="btn-secondary btn-sm" onClick={save} disabled={busy}>
        <CloudDownload size={15} aria-hidden /> Save {label} for offline
      </button>
      <p className="text-sm text-muted" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
