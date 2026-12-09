import { HttpError, problem, readJson, route } from "@/lib/http";
import { createNote, listNotes } from "@/lib/notes";
import { createNoteSchema, fieldErrors, listQuerySchema } from "@/lib/validation";

/** GET /api/notes?cursor=&limit= : newest first, keyset paginated. */
export const GET = route(async (request) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = listQuerySchema.safeParse(params);
  if (!parsed.success) return problem(400, "Some query parameters are invalid.", { fields: fieldErrors(parsed.error) });
  return Response.json(await listNotes(parsed.data));
});

/** POST /api/notes {title, body}: 201 with Location, or 400 with field messages. */
export const POST = route(async (request) => {
  const parsed = createNoteSchema.safeParse(await readJson(request));
  if (!parsed.success) throw new HttpError(400, "Some fields are invalid.", { fields: fieldErrors(parsed.error) });
  const note = await createNote(parsed.data);
  return Response.json(note, { status: 201, headers: { location: `/api/notes/${note.id}` } });
});
