"use client";

import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

import { ApiError } from "./client";

// ---- Toasts ----

type Toast = { id: number; kind: "ok" | "error"; text: string };
const ToastContext = createContext<(kind: Toast["kind"], text: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 7000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="admin-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`admin-toast ${t.kind}`}>
            {t.kind === "ok" ? <CheckCircle2 size={16} aria-hidden /> : <AlertTriangle size={16} aria-hidden />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ---- Errors ----

/** Shows an API error with its list of content problems or field errors. */
export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const e = error instanceof ApiError ? error : null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div className="callout callout-warn" role="alert">
      <div className="callout-title">
        <AlertTriangle size={16} aria-hidden /> {e?.status === 422 ? "The content has problems" : "Could not save"}
      </div>
      <p>{message}</p>
      {e && e.issues.length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {e.issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      ) : null}
      {e && Object.keys(e.fields).length > 0 ? (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {Object.entries(e.fields).map(([f, m]) => (
            <li key={f}>
              <code>{f}</code>: {m}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---- Data loading ----

/** Loads data from the admin API, with reload. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data, error: null, loading: false }),
      (error) => !controller.signal.aborted && setState({ data: null, error, loading: false }),
    );
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload, setData: (data: T) => setState({ data, error: null, loading: false }) };
}

export function Loading() {
  return (
    <p className="flex items-center gap-2 text-muted">
      <Loader2 size={16} className="animate-spin" aria-hidden /> Loading…
    </p>
  );
}

// ---- Form fields ----

export function Field({
  label,
  hint,
  children,
  wide = false,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`admin-field${wide ? " wide" : ""}`}>
      <span className="admin-label">{label}</span>
      {children}
      {hint ? <span className="admin-hint">{hint}</span> : null}
    </label>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${status === "PUBLISHED" ? "badge-published" : "badge-draft"}`}>{status === "PUBLISHED" ? "live" : "hidden"}</span>;
}

export function Counts({ c }: { c: { medium: number; hard: number; advanced: number; total: number } }) {
  const ok = (n: number, want: number) => (n === want ? "count-ok" : "count-low");
  return (
    <span className="admin-counts" title="Medium / Hard / Advanced (target 15 / 20 / 15)">
      <span className={ok(c.medium, 15)}>{c.medium}</span>/<span className={ok(c.hard, 20)}>{c.hard}</span>/
      <span className={ok(c.advanced, 15)}>{c.advanced}</span>
    </span>
  );
}
