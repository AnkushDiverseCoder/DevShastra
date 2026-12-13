"use client";

/** Talks to public/sw.js. Every call is a no-op where service workers are unavailable. */

export type SaveProgress = { saved: number; failed: number; total: number; done: boolean };

export function swSupported() {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator;
}

async function controller(): Promise<ServiceWorker | null> {
  if (!swSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return navigator.serviceWorker.controller ?? reg?.active ?? null;
}

function ask(worker: ServiceWorker, message: unknown, onMessage: (data: Record<string, unknown>) => boolean) {
  return new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      if (onMessage(e.data as Record<string, unknown>)) {
        channel.port1.close();
        resolve();
      }
    };
    worker.postMessage(message, [channel.port2]);
  });
}

/** Saves pages (and the files they load) for offline reading. Resolves false if there is no worker yet. */
export async function savePages(urls: string[], onProgress: (p: SaveProgress) => void): Promise<boolean> {
  const worker = await controller();
  if (!worker) return false;
  await ask(worker, { type: "save", urls }, (d) => {
    const done = d.type === "done";
    onProgress({ saved: Number(d.saved), failed: Number(d.failed), total: Number(d.total), done });
    return done;
  });
  return true;
}

/** Paths of the pages saved on this device. */
export async function savedPaths(): Promise<string[]> {
  const worker = await controller();
  if (!worker) return [];
  let paths: string[] = [];
  await ask(worker, { type: "list" }, (d) => {
    paths = Array.isArray(d.paths) ? (d.paths as string[]) : [];
    return true;
  });
  return paths;
}
