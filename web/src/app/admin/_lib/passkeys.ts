"use client";

import { api, type Session } from "./client";

/**
 * Passkeys (WebAuthn) for the admin console. The server sends options as JSON with base64url
 * strings for the binary fields; the browser API wants ArrayBuffers, and sends ArrayBuffers back.
 * These helpers convert both ways, the same steps Spring Security's own login script takes.
 *
 * Any authenticator works: Windows Hello (a PIN is enough, no camera or fingerprint reader needed),
 * Google Password Manager, iCloud Keychain, a phone over QR code, or a security key.
 */

type Json = Record<string, unknown>;
type Started = { requestId: string; options: Json };

export function passkeysSupported() {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

const toB64 = (buf: ArrayBuffer | null | undefined) =>
  buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : undefined;

function fromB64(s: string): ArrayBuffer {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Browsers reject `null` for optional WebAuthn members, so drop them. */
function dropNulls<T>(v: T): T {
  if (Array.isArray(v)) return v.map(dropNulls) as T;
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Json)
        .filter(([, x]) => x !== null && x !== undefined)
        .map(([k, x]) => [k, dropNulls(x)]),
    ) as T;
  }
  return v;
}

const descriptors = (list: unknown) =>
  ((list as Array<Json & { id: string }>) ?? []).map((d) => ({ ...d, id: fromB64(d.id) }));

function baseCredential(cred: PublicKeyCredential) {
  return {
    id: cred.id,
    rawId: toB64(cred.rawId),
    type: cred.type,
    clientExtensionResults: cred.getClientExtensionResults(),
    authenticatorAttachment: cred.authenticatorAttachment ?? undefined,
  };
}

/** Turns the browser's DOMException into a sentence a person can act on. */
export function passkeyErrorMessage(err: unknown, action: "sign in" | "add"): string {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError") return "The passkey prompt was closed or timed out. Try again.";
    if (err.name === "InvalidStateError") return "This device or password manager already has a DevShastra passkey.";
    if (err.name === "SecurityError")
      return "Passkeys need HTTPS, or http://localhost when testing (an address like 127.0.0.1 does not work).";
    if (err.name === "AbortError") return "Cancelled.";
  }
  if (err instanceof Error) return err.message;
  return action === "add" ? "Could not add the passkey." : "Passkey sign-in failed.";
}

/** Signs in with any passkey saved for this site. No username needed. */
export async function signInWithPasskey(): Promise<Session> {
  const { requestId, options } = await api<Started>("/auth/passkey/options", { method: "POST" });
  const o = dropNulls(options);
  const cred = (await navigator.credentials.get({
    publicKey: {
      ...(o as unknown as PublicKeyCredentialRequestOptions),
      challenge: fromB64(o.challenge as string),
      allowCredentials: descriptors(o.allowCredentials) as PublicKeyCredentialDescriptor[],
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new DOMException("No passkey was chosen", "NotAllowedError");
  const r = cred.response as AuthenticatorAssertionResponse;
  return api<Session>("/auth/passkey", {
    json: {
      requestId,
      credential: {
        ...baseCredential(cred),
        response: {
          authenticatorData: toB64(r.authenticatorData),
          clientDataJSON: toB64(r.clientDataJSON),
          signature: toB64(r.signature),
          userHandle: toB64(r.userHandle),
        },
      },
    },
  });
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
  const o = dropNulls(options);
  const user = o.user as Json & { id: string };
  const cred = (await navigator.credentials.create({
    publicKey: {
      ...(o as unknown as PublicKeyCredentialCreationOptions),
      challenge: fromB64(o.challenge as string),
      user: { ...(user as unknown as PublicKeyCredentialUserEntity), id: fromB64(user.id) },
      excludeCredentials: descriptors(o.excludeCredentials) as PublicKeyCredentialDescriptor[],
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new DOMException("No passkey was created", "NotAllowedError");
  const r = cred.response as AuthenticatorAttestationResponse;
  return api<Passkey>("/passkeys", {
    json: {
      requestId,
      publicKey: {
        label,
        credential: {
          ...baseCredential(cred),
          response: {
            attestationObject: toB64(r.attestationObject),
            clientDataJSON: toB64(r.clientDataJSON),
            transports: typeof r.getTransports === "function" ? r.getTransports() : [],
          },
        },
      },
    },
  });
}
