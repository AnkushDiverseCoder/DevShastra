"use client";

import { createCredential, getAssertion, type Started } from "@/lib/webauthn";

import { api, type Session } from "./client";

/** Passkeys for the admin console. The WebAuthn conversions live in @/lib/webauthn. */

export { passkeyErrorMessage, passkeysSupported } from "@/lib/webauthn";

/** Signs in with any passkey saved for this site. No username needed. */
export async function signInWithPasskey(): Promise<Session> {
  const { requestId, options } = await api<Started>("/auth/passkey/options", { method: "POST" });
  return api<Session>("/auth/passkey", { json: { requestId, credential: await getAssertion(options) } });
}

export type Passkey = {
  id: string;
  label: string;
  created: string | null;
  lastUsed: string | null;
  synced: boolean;
  transports: string[];
};

/** Creates a passkey for the signed-in admin and saves it under `label`. */
export async function addPasskey(label: string): Promise<Passkey> {
  const { requestId, options } = await api<Started>("/passkeys/options", { method: "POST" });
  return api<Passkey>("/passkeys", {
    json: { requestId, publicKey: { label, credential: await createCredential(options) } },
  });
}
