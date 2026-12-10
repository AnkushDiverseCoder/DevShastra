import { Search } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Breadcrumbs, PageHeader } from "@/components/ui";

import { SearchView } from "./SearchView";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default function SearchPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Search" }]} />}
        icon={
          <span className="section-icon large reveal">
            <Search size={26} aria-hidden />
          </span>
        }
        title="Search"
        lead="Topics, questions, library entries and projects. Press / or Ctrl K on any page to open search."
      />
      <div className="container-ds page-body">
        <Suspense fallback={<p className="text-muted">Loading search…</p>}>
          <SearchView />
        </Suspense>
      </div>
    </>
  );
}
