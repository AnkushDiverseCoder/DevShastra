"use client";

import type { ReactNode } from "react";

/** Opens the browser's print dialog, where "Save as PDF" is available. Print styles hide the site chrome. */
export function PrintButton({ children, className = "aside-link" }: { children: ReactNode; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()}>
      {children}
    </button>
  );
}
