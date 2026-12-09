"use server";

import type { ReactNode } from "react";

import { renderPreview } from "@/lib/mdx";

const API = process.env.API_INTERNAL_URL ?? "http://localhost:8080";
const MAX = 400_000;

/**
 * Renders MDX exactly like the public site does. Server actions are public endpoints,
 * so the caller's admin token is checked with the API first.
 */
export async function previewMdx(token: string, source: string): Promise<ReactNode> {
  if (typeof source !== "string" || source.length > MAX) return "Content is too large to preview.";
  const me = await fetch(`${API}/api/admin/auth/me`, {
    headers: { authorization: `Bearer ${String(token)}` },
    cache: "no-store",
  }).catch(() => null);
  if (!me?.ok) return "Sign in again to preview.";
  return renderPreview(source, "mdx");
}
