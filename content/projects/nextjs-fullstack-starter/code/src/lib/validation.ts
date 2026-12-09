import { z } from "zod";

/** Shared by the API routes and the server action, so both accept exactly the same input. */
export const createNoteSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200, "Use at most 200 characters."),
  body: z.string().trim().max(10_000, "Use at most 10,000 characters.").default(""),
});

export const listQuerySchema = z.object({
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const idSchema = z.coerce.number().int().positive();

export type CreateNote = z.infer<typeof createNoteSchema>;

/** { title: "Title is required." }: the first message for each invalid field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}
