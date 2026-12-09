"use client";

import { useSyncExternalStore } from "react";

/**
 * Reading progress, saved only in this browser (no account needed).
 * Key: "section/topic" → status. Missing means "not started".
 */
export type Status = "in-progress" | "completed";
export type ProgressMap = Record<string, Status>;

const STORAGE_KEY = "devshastra:progress:v1";
const EMPTY: ProgressMap = {};

let cache: ProgressMap | null = null;
const listeners = new Set<() => void>();

function read(): ProgressMap {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    cache = sanitize(parsed);
  } catch {
    cache = {};
  }
  return cache;
}

function write(next: ProgressMap) {
  cache = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: keep progress for this tab only.
  }
  listeners.forEach((l) => l());
}

function sanitize(value: unknown): ProgressMap {
  const out: ProgressMap = {};
  if (value && typeof value === "object") {
    for (const [key, status] of Object.entries(value as Record<string, unknown>)) {
      if (/^[a-z0-9-]+\/[a-z0-9-]+$/.test(key) && (status === "in-progress" || status === "completed")) {
        out[key] = status;
      }
    }
  }
  return out;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Returns null on the server and during hydration, so the server HTML never depends on storage. */
export function useProgress(): ProgressMap | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export function setStatus(key: string, status: Status | "not-started") {
  const next = { ...read() };
  if (status === "not-started") delete next[key];
  else next[key] = status;
  write(next);
}

export function exportProgress(): string {
  return JSON.stringify({ app: "devshastra", version: 1, progress: read() }, null, 2);
}

export function importProgress(json: string): number {
  const parsed = JSON.parse(json) as { progress?: unknown };
  const incoming = sanitize(parsed.progress ?? parsed);
  write({ ...read(), ...incoming });
  return Object.keys(incoming).length;
}

export function countCompleted(progress: ProgressMap | null, keys: string[]) {
  if (!progress) return { completed: 0, inProgress: 0 };
  let completed = 0;
  let inProgress = 0;
  for (const k of keys) {
    if (progress[k] === "completed") completed++;
    else if (progress[k] === "in-progress") inProgress++;
  }
  return { completed, inProgress };
}

export { EMPTY };
