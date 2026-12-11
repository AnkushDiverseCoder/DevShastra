import { normalizeOutput } from "../grading";

/** Hex SHA-256 of the normalised output. The API compares it with the hash of the expected output. */
export async function outputHash(stdout: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizeOutput(stdout)));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
