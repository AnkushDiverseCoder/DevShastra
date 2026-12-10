import type { ReactNode } from "react";

/** Table whose body rows are rounded grey bands. Use <th>/<td> as usual; add className="num" for numbers. */
export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="table-scroll">
      <table className="ds-table">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}
