"use client";

import { KeyRound, Trash2 } from "lucide-react";
import { type FormEvent, useState, useSyncExternalStore } from "react";

import { api } from "../_lib/client";
import { addPasskey, type Passkey, passkeyErrorMessage, passkeysSupported } from "../_lib/passkeys";
import { ErrorBox, Loading, useLoad, useToast } from "../_lib/ui";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Never";

function kind(p: Passkey) {
  if (p.transports.includes("hybrid")) return "Phone";
  if (p.transports.some((t) => t === "usb" || t === "nfc" || t === "ble")) return "Security key";
  return p.synced ? "Synced (password manager)" : "This device";
}

export default function PasskeysPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad((signal) => api<Passkey[]>("/passkeys", { signal }), []);
  const [busy, setBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const supported = useSyncExternalStore(() => () => {}, passkeysSupported, () => true);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const label = String(new FormData(form).get("label") ?? "").trim();
    setBusy(true);
    setAddError(null);
    try {
      await addPasskey(label);
      form.reset();
      toast("ok", `Passkey "${label}" added`);
      reload();
    } catch (err) {
      setAddError(passkeyErrorMessage(err, "add"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Passkey) {
    if (!confirm(`Remove the passkey "${p.label}"? It will no longer sign you in.`)) return;
    try {
      await api(`/passkeys/${encodeURIComponent(p.id)}`, { method: "DELETE" });
      toast("ok", `Passkey "${p.label}" removed`);
      reload();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "Could not remove the passkey");
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="page-title text-3xl">Passkeys</h1>
        <p className="text-muted">
          Sign in without typing the password. A passkey is a key pair: the private half never leaves your device or
          password manager, and it only works on this site, so a look-alike site cannot use it.
        </p>
      </header>

      <section className="panel space-y-4">
        <h2 className="text-lg font-bold">Add a passkey</h2>
        <p className="text-sm text-muted">
          Your browser will ask where to save it. Any of these work:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>
            <strong>Windows Hello</strong>: a PIN is enough. No camera or fingerprint reader needed.
          </li>
          <li>
            <strong>Google Password Manager</strong> (Chrome): synced to your Google account, unlocked with your screen
            lock or Google Password Manager PIN.
          </li>
          <li>
            <strong>iCloud Keychain</strong>, <strong>a phone</strong> (scan the QR code), or a{" "}
            <strong>security key</strong>.
          </li>
        </ul>
        {supported ? (
          <form onSubmit={add} className="flex flex-wrap items-end gap-3">
            <label className="admin-field min-w-[16rem] flex-1">
              <span className="admin-label">Name</span>
              <input
                name="label"
                className="input"
                required
                maxLength={60}
                placeholder="e.g. Work laptop (Windows Hello)"
              />
            </label>
            <button className="btn-primary" disabled={busy}>
              <KeyRound size={16} aria-hidden /> {busy ? "Waiting for your device…" : "Add passkey"}
            </button>
          </form>
        ) : (
          <p className="callout callout-warn text-sm">This browser does not support passkeys.</p>
        )}
        {addError ? (
          <p className="text-sm text-[var(--rose)]" role="alert">
            {addError}
          </p>
        ) : null}
      </section>

      <section>
        <h2 className="section-heading">Your passkeys</h2>
        {loading ? (
          <Loading />
        ) : error || !data ? (
          <ErrorBox error={error} />
        ) : data.length === 0 ? (
          <p className="text-muted">No passkeys yet. You sign in with the password until you add one.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Kind</th>
                  <th>Added</th>
                  <th>Last used</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="font-semibold">{p.label}</td>
                    <td>{kind(p)}</td>
                    <td>{when(p.created)}</td>
                    <td>{when(p.lastUsed)}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => remove(p)}
                        aria-label={`Remove ${p.label}`}
                      >
                        <Trash2 size={14} aria-hidden /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">
          The password keeps working, so you cannot lock yourself out by removing a passkey.
        </p>
      </section>
    </div>
  );
}
