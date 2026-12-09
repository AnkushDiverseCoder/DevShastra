/** Liveness: the process is up. Does not touch the database, so a database blip does not restart the app. */
export function GET() {
  return Response.json({ status: "UP" });
}
