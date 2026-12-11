/**
 * Shows SQL rows as a table. Works on the server (problem examples) and in the workspace (run results).
 * Graded SQL output is text (public/runner/sql-core.mjs): rows on lines, values split by tabs, NULL for null,
 * and \\ \t \n escaped. parseResultText turns that text back into rows.
 */

export function parseResultText(text: string): (string | null)[][] {
  if (!text.trim()) return [];
  return text.split("\n").map((line) =>
    line.split("\t").map((v) => (v === "NULL" ? null : v.replace(/\\(\\|t|n|r)/g, (_, c: string) => ({ "\\": "\\", t: "\t", n: "\n", r: "\r" })[c] ?? c))),
  );
}

export function SqlResultTable({
  columns,
  rows,
  total,
  label,
}: {
  columns: string[];
  rows: (string | null)[][];
  total?: number;
  label: string;
}) {
  const width = Math.max(columns.length, ...rows.map((r) => r.length));
  const heads = Array.from({ length: width }, (_, i) => columns[i] ?? `column ${i + 1}`);
  const count = total ?? rows.length;
  return (
    <div className="sql-result">
      <div className="sql-result-scroll" tabIndex={0} role="region" aria-label={`${label}, ${count} ${count === 1 ? "row" : "rows"}`}>
        <table className="sql-table">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              {heads.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={width || 1} className="text-muted">
                  (no rows)
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i}>
                  {heads.map((_, j) => (
                    <td key={j}>{r[j] === null ? <span className="sql-null">NULL</span> : r[j]}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-muted text-sm">
        {count} {count === 1 ? "row" : "rows"}
        {count > rows.length ? `, first ${rows.length} shown` : ""}
      </p>
    </div>
  );
}
