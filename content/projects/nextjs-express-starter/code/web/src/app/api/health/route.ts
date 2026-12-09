/** Liveness for the container healthcheck. Does not call the backend, so one slow service can't restart the other. */
export function GET() {
  return Response.json({ status: "UP" });
}
