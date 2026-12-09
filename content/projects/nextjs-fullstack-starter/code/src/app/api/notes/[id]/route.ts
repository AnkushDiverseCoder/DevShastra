import { HttpError, route } from "@/lib/http";
import { deleteNote, getNote } from "@/lib/notes";
import { idSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/notes/[id]">;

async function noteId(ctx: Ctx) {
  const parsed = idSchema.safeParse((await ctx.params).id);
  if (!parsed.success) throw new HttpError(404, "Note not found.");
  return parsed.data;
}

export const GET = route<Ctx>(async (_request, ctx) => {
  const id = await noteId(ctx);
  const note = await getNote(id);
  if (!note) throw new HttpError(404, `Note ${id} not found.`);
  return Response.json(note);
});

export const DELETE = route<Ctx>(async (_request, ctx) => {
  const id = await noteId(ctx);
  if (!(await deleteNote(id))) throw new HttpError(404, `Note ${id} not found.`);
  return new Response(null, { status: 204 });
});
