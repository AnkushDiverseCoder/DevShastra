"use server";

import { revalidatePath } from "next/cache";

import { createNote, deleteNote } from "@/lib/notes";
import { createNoteSchema, fieldErrors, idSchema } from "@/lib/validation";

export type FormState = { error?: string; fields?: Record<string, string>; ok?: boolean };

/** Same validation as POST /api/notes; the page calls the data layer directly, with no HTTP hop. */
export async function addNote(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = createNoteSchema.safeParse({ title: form.get("title") ?? "", body: form.get("body") ?? "" });
  if (!parsed.success) return { error: "Some fields are invalid.", fields: fieldErrors(parsed.error) };
  try {
    await createNote(parsed.data);
  } catch (e) {
    console.error("addNote failed", e);
    return { error: "Could not save the note. Try again." };
  }
  revalidatePath("/");
  return { ok: true };
}

export async function removeNote(form: FormData) {
  const id = idSchema.safeParse(form.get("id"));
  if (!id.success) return;
  await deleteNote(id.data);
  revalidatePath("/");
}
