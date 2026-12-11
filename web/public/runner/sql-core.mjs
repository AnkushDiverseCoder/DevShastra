// SQL problem runner core, shared by the browser worker (public/runner/sql.mjs) and the reference-solution
// checker (scripts/verify-solutions.mjs), so both turn a result into exactly the same text.
//
// A run: reset the database, load the problem's schema and the test's data, then
//   query mode:  run the learner's single statement in a READ ONLY transaction; its rows are the output;
//   script mode: run the learner's statements, then the problem's check query; the check's rows are the output.
// Output text: one line per row, values joined by a tab, NULL written as NULL, and \ tab newline escaped as
// \\ \t \n. Rows are sorted unless the problem asks for an order. Values are PostgreSQL's own text form.

const MAX_OUTPUT = 4 * 1024 * 1024; // keep in step with src/lib/learn/run/protocol.ts
const MAX_ROWS = 100_000;
const SHOWN_ROWS = 200;

// Return every built-in type as PostgreSQL's text, never as a JS number, Date or array.
const TEXT = (x) => x;
const PARSERS = {};
for (let oid = 1; oid < 16384; oid++) PARSERS[oid] = TEXT;

const RESET = `
ROLLBACK;
RESET ALL;
SET TimeZone = 'UTC';
DO $$
DECLARE s text;
BEGIN
  FOR s IN SELECT nspname FROM pg_namespace
           WHERE nspname NOT IN ('pg_catalog', 'information_schema') AND nspname NOT LIKE 'pg\\_%'
  LOOP
    EXECUTE format('DROP SCHEMA %I CASCADE', s);
  END LOOP;
END $$;
CREATE SCHEMA public;`;

function escapeValue(v) {
  return v === null ? "NULL" : String(v).replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r");
}

/** The output text of a result, as graded. */
export function resultText(rows, ordered) {
  const lines = rows.map((r) => r.map(escapeValue).join("\t"));
  if (!ordered) lines.sort();
  return lines.join("\n");
}

/** psql-style error text: ERROR, the line with a caret under the position, then DETAIL and HINT. */
export function errorText(e, source) {
  const out = [`ERROR:  ${e.message ?? String(e)}`];
  const pos = Number(e.position);
  if (source && pos > 0 && pos <= source.length + 1) {
    const before = source.slice(0, pos - 1);
    const lineNo = before.split("\n").length;
    const lineStart = before.lastIndexOf("\n") + 1;
    const lineEnd = source.indexOf("\n", lineStart);
    const line = source.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
    const prefix = `LINE ${lineNo}: `;
    out.push(prefix + line, " ".repeat(prefix.length + (pos - 1 - lineStart)) + "^");
  }
  if (e.detail) out.push(`DETAIL:  ${e.detail}`);
  if (e.hint) out.push(`HINT:  ${e.hint}`);
  return out.join("\n");
}

/** Errors in class 42 (syntax error or access rule violation: unknown column, bad GROUP BY…) are compile errors. */
function statusOf(e) {
  return typeof e?.code === "string" && e.code.startsWith("42") ? "compile_error" : "runtime_error";
}

function friendly(e) {
  // Error fields such as message are not enumerable, so copy them by name.
  const f = { message: e?.message ?? String(e), code: e?.code, position: e?.position, detail: e?.detail, hint: e?.hint };
  if (f.code === "42601" && /multiple commands/.test(f.message)) {
    return { ...f, message: "write one SQL statement here: a single SELECT, or a WITH … SELECT", position: undefined };
  }
  if (f.code === "25006") return { ...f, hint: "This problem asks for a query that only reads data." };
  return f;
}

/**
 * Runs one test. `db` is a PGlite instance. Returns { status, stdout, stderr, timeMs, table }.
 * `table` ({ columns, rows, total }) is for display only: at most SHOWN_ROWS raw rows.
 */
export async function runSql(db, { code, schema, data, mode, check, ordered }) {
  await db.exec(RESET);
  try {
    if (schema) await db.exec(schema);
    if (data) await db.exec(data);
  } catch (e) {
    return { status: "runtime_error", stdout: "", stderr: "The test data could not be loaded.\n" + errorText(e, data), timeMs: 0 };
  }
  if (!code.trim()) return { status: "compile_error", stdout: "", stderr: "ERROR:  the query is empty", timeMs: 0 };

  const started = performance.now();
  let result;
  {
    if (mode === "script") {
      try {
        await db.exec(code);
      } catch (e) {
        return { status: statusOf(e), stdout: "", stderr: errorText(friendly(e), code), timeMs: Math.round(performance.now() - started) };
      }
      try {
        result = await db.query(check, [], { rowMode: "array", parsers: PARSERS });
      } catch (e) {
        // The learner's script left the database in a state the check cannot read (e.g. a dropped table).
        return { status: "runtime_error", stdout: "", stderr: "The check query failed after your statements ran.\n" + errorText(e, check), timeMs: Math.round(performance.now() - started) };
      }
    } else {
      await db.exec("BEGIN READ ONLY");
      try {
        result = await db.query(code, [], { rowMode: "array", parsers: PARSERS });
      } catch (e) {
        return { status: statusOf(e), stdout: "", stderr: errorText(friendly(e), code), timeMs: Math.round(performance.now() - started) };
      } finally {
        await db.exec("ROLLBACK");
      }
    }
  }
  const timeMs = Math.round(performance.now() - started);
  const rows = result.rows ?? [];
  const columns = (result.fields ?? []).map((f) => f.name);
  const table = { columns, rows: rows.slice(0, SHOWN_ROWS), total: rows.length };
  if (rows.length > MAX_ROWS) return { status: "output_limit", stdout: "", stderr: `The result has ${rows.length} rows.`, timeMs, table };
  const stdout = resultText(rows, ordered);
  if (stdout.length > MAX_OUTPUT) return { status: "output_limit", stdout: "", stderr: "", timeMs, table };
  return { status: "ok", stdout, stderr: "", timeMs, table };
}
