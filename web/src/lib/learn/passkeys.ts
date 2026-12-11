"use client";

import { createCredential, getAssertion, type Started } from "@/lib/webauthn";

import { learnApi } from "./client";

export type SignedIn = { id: string; displayName: string; created: boolean };

/** Creates a learner account with a new passkey. */
export async function signUpWithPasskey(displayName: string): Promise<SignedIn> {
  const { requestId, options } = await learnApi<Started>("/auth/passkey/register/options", { json: { displayName } });
  const credential = await createCredential(options);
  return learnApi<SignedIn>("/auth/passkey/register", {
    json: { requestId, publicKey: { label: "DevShastra", credential } },
  });
}

/** Signs in with any DevShastra passkey on this device or in a password manager. */
export async function signInWithPasskey(): Promise<SignedIn> {
  const { requestId, options } = await learnApi<Started>("/auth/passkey/options", { method: "POST" });
  return learnApi<SignedIn>("/auth/passkey", { json: { requestId, credential: await getAssertion(options) } });
}
