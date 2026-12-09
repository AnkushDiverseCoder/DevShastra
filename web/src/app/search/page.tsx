import type { Metadata } from "next";
import { Suspense } from "react";

import { SearchView } from "./SearchView";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function SearchPage() {
  return (
    <div className="container-ds py-10">
      <h1 className="page-title">Search</h1>
      <Suspense fallback={<p className="mt-6 text-muted">Loading search…</p>}>
        <SearchView />
      </Suspense>
    </div>
  );
}
