"use server";

import { revalidatePath } from "next/cache";

import { ApiError, createNote, deleteNote } from "@/lib/api";

export type FormState = { error?: string; fields?: Record<string, string>; ok?: boolean };

/** Server action for the form. Validation messages come from the backend, the single source of truth. */
export async function addNote(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await createNote(String(form.get("title") ?? ""), String(form.get("body") ?? ""));
  } catch (e) {
    if (e instanceof ApiError && e.status === 400) return { error: e.message, fields: e.fields };
    console.error("addNote failed", e);
    return { error: "Could not save the note. Try again." };
  }
  revalidatePath("/");
  return { ok: true };
}

export async function removeNote(form: FormData) {
  const id = Number(form.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return;
  try {
    await deleteNote(id);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e; // already gone is fine
  }
  revalidatePath("/");
}
