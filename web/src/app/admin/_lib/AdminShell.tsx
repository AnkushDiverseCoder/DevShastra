"use client";

import { FolderKanban, Gauge, GraduationCap, KeyRound, Layers, Library, LogOut, Package, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { api, ApiError, loadSession, type Session, saveSession } from "./client";
import { passkeyErrorMessage, passkeysSupported, signInWithPasskey } from "./passkeys";
import { ToastProvider } from "./ui";

function subscribe(cb: () => void) {
  window.addEventListener("devshastra:auth", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("devshastra:auth", cb);
    window.removeEventListener("storage", cb);
  };
}

/** Raw token string so the snapshot is stable between renders. */
function useSessionKey() {
  return useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem("devshastra:admin-token"),
    () => undefined,
  );
}

const NAV = [
  { href: "/admin", label: "Dashboard", icon: Gauge },
  { href: "/admin/sections", label: "Sections & topics", icon: Layers },
  { href: "/admin/library", label: "Library", icon: Library },
  { href: "/admin/projects", label: "Projects & templates", icon: Package },
  { href: "/admin/tracks", label: "Tracks & review", icon: GraduationCap },
  { href: "/admin/content", label: "Import / export", icon: Wrench },
  { href: "/admin/passkeys", label: "Passkeys", icon: KeyRound },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const key = useSessionKey();
  const pathname = usePathname();

  // Sign out automatically when the token expires.
  useEffect(() => {
    const s = key ? loadSession() : null;
    if (!s) return;
    const ms = new Date(s.expiresAt).getTime() - Date.now();
    const t = setTimeout(() => saveSession(null), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [key]);

  if (key === undefined) return null; // server render / hydration
  const session = key ? loadSession() : null;
  if (!session) return <Login />;

  return (
    <ToastProvider>
      <div className="admin-layout">
        <aside className="admin-nav" aria-label="Admin">
          <p className="admin-nav-title">
            <FolderKanban size={16} aria-hidden /> Admin console
          </p>
          {NAV.map((n) => {
            const active = n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href) ||
              (n.href === "/admin/sections" && pathname.startsWith("/admin/topics"));
            return (
              <Link key={n.href} href={n.href} className={`admin-nav-link${active ? " active" : ""}`}>
                <n.icon size={16} aria-hidden /> {n.label}
              </Link>
            );
          })}
          <div className="mt-auto border-t border-[var(--border)] pt-3 text-sm">
            <p className="text-muted">Signed in as {session.username}</p>
            <button type="button" className="btn-ghost mt-1 px-0" onClick={() => saveSession(null)}>
              <LogOut size={14} aria-hidden /> Sign out
            </button>
          </div>
        </aside>
        <div className="admin-main">{children}</div>
      </div>
    </ToastProvider>
  );
}

function Login() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"password" | "passkey" | null>(null);
  const canPasskey = useSyncExternalStore(
    () => () => {},
    passkeysSupported,
    () => false,
  );

  async function passkey() {
    setBusy("passkey");
    setError(null);
    try {
      saveSession(await signInWithPasskey());
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Too many failed attempts. Wait 15 minutes and try again."
          : err instanceof ApiError && err.status === 401
            ? "That passkey was not accepted. It may have been removed, or it belongs to another site."
            : passkeyErrorMessage(err, "sign in"),
      );
    } finally {
      setBusy(null);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy("password");
    setError(null);
    try {
      const s = await api<Session>("/auth/login", {
        json: { username: form.get("username"), password: form.get("password") },
      });
      saveSession(s);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Too many failed attempts. Wait 15 minutes and try again."
          : err instanceof ApiError && err.status === 503
            ? "The admin console is not configured on the server (DEVSHASTRA_ADMIN_PASSWORD)."
            : err instanceof Error
              ? err.message
              : "Sign-in failed.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="container-ds flex justify-center py-16">
      <form onSubmit={submit} className="panel w-full max-w-sm space-y-4">
        <h1 className="text-xl font-bold">Admin sign-in</h1>
        <label className="admin-field">
          <span className="admin-label">Username</span>
          <input name="username" className="input" autoComplete="username" required defaultValue="admin" />
        </label>
        <label className="admin-field">
          <span className="admin-label">Password</span>
          <input name="password" type="password" className="input" autoComplete="current-password" required />
        </label>
        {error ? (
          <p className="text-sm text-[var(--rose)]" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn-primary w-full justify-center" disabled={busy !== null}>
          {busy === "password" ? "Signing in…" : "Sign in"}
        </button>
        {canPasskey ? (
          <>
            <div className="login-or" aria-hidden>
              <span>or</span>
            </div>
            <button
              type="button"
              className="btn-ghost w-full justify-center border border-[var(--border)]"
              onClick={passkey}
              disabled={busy !== null}
            >
              <KeyRound size={16} aria-hidden /> {busy === "passkey" ? "Waiting for your passkey…" : "Sign in with a passkey"}
            </button>
            <p className="text-xs text-muted">
              Works with a Windows Hello PIN, Google Password Manager, iCloud Keychain, your phone, or a security key.
              No camera or fingerprint reader needed. Add one under Passkeys after signing in.
            </p>
          </>
        ) : null}
      </form>
    </div>
  );
}
