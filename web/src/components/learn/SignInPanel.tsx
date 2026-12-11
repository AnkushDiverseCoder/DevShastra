"use client";

import { Fingerprint, KeyRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { learnApi } from "@/lib/learn/client";
import { signInWithPasskey, signUpWithPasskey } from "@/lib/learn/passkeys";
import { refresh, useLearn } from "@/lib/learn/store";
import { passkeyErrorMessage, passkeysSupported } from "@/lib/webauthn";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Sign in or create an account with a passkey or Google. Guest progress is merged after sign-in. */
export function SignInPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const s = useLearn();
  const next = safeNext(params.get("next"));
  const [google, setGoogle] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"signin" | "signup" | null>(null);
  const [error, setError] = useState<string | null>(
    params.get("error") === "google" ? "Google sign-in did not finish. Try again, or use a passkey." : null,
  );
  const supported = useSyncExternalStore(noSubscribe, passkeysSupported, () => true);

  useEffect(() => {
    learnApi<{ google: boolean }>("/auth/providers")
      .then((p) => setGoogle(p.google))
      .catch(() => setGoogle(false));
  }, []);

  useEffect(() => {
    if (s?.mode === "signed-in") router.replace(next);
  }, [s?.mode, next, router]);

  async function done() {
    await refresh();
    router.replace(next);
  }

  async function signIn() {
    setBusy("signin");
    setError(null);
    try {
      await signInWithPasskey();
      await done();
    } catch (e) {
      setError(passkeyErrorMessage(e, "sign in"));
    } finally {
      setBusy(null);
    }
  }

  async function signUp(e: React.FormEvent) {
    e.preventDefault();
    setBusy("signup");
    setError(null);
    try {
      await signUpWithPasskey(name);
      await done();
    } catch (err) {
      setError(passkeyErrorMessage(err, "add"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="signin-card practice-card">
      <h2 className="text-lg font-semibold">Sign in</h2>
      <p className="mt-1 text-sm text-muted">
        Sync your progress and mistake notebook across devices. Reading never needs an account.
      </p>

      {google ? (
        <>
          <a href={`/api/auth/google/start?next=${encodeURIComponent(next)}`} className="btn-secondary google-btn mt-5">
            <GoogleMark /> Continue with Google
          </a>
          <p className="divider-text">or use a passkey</p>
        </>
      ) : null}

      {!supported ? (
        <p className="form-error" role="alert">
          This browser does not support passkeys. Try a recent Chrome, Edge, Safari or Firefox.
        </p>
      ) : null}

      <button
        type="button"
        className={`btn-dark w-full ${google ? "" : "mt-5"}`}
        onClick={() => void signIn()}
        disabled={busy !== null || !supported}
      >
        <KeyRound size={17} aria-hidden /> {busy === "signin" ? "Waiting for your passkey…" : "Sign in with a passkey"}
      </button>
      <p className="mt-2 text-xs text-muted">
        Works with Windows Hello (a PIN is enough), Google Password Manager, iCloud Keychain, your phone or a security key.
      </p>

      <p className="divider-text">new here?</p>
      <form onSubmit={(e) => void signUp(e)} className="grid gap-3">
        <label className="field">
          <span className="field-label">Your name</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
            autoComplete="nickname"
            placeholder="Shown only to you"
          />
        </label>
        <button type="submit" className="btn-secondary" disabled={busy !== null || !supported || name.trim() === ""}>
          <Fingerprint size={17} aria-hidden /> {busy === "signup" ? "Creating your passkey…" : "Create an account with a passkey"}
        </button>
      </form>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      <p className="mt-5 text-xs text-muted">
        We store only your name and how you sign in. No email, no password. <Link href="/privacy">Privacy</Link>
      </p>
    </div>
  );
}

const noSubscribe = () => () => undefined;

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/learn";
}
