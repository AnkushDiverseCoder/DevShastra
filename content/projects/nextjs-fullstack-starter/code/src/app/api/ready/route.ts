import { ping } from "@/lib/notes";

/** Readiness: the app can reach the database. Load balancers should only send traffic when this is 200. */
export async function GET() {
  try {
    await ping();
    return Response.json({ status: "UP" });
  } catch {
    return Response.json({ status: "DOWN" }, { status: 503 });
  }
}
