import type { Metadata } from "next";
import Link from "next/link";

import { LibraryGrid } from "@/components/library/LibraryGrid";
import { getLibraryKinds } from "@/lib/api";

export const metadata: Metadata = {
  title: "Library",
  description:
    "X vs Y comparisons, an error encyclopedia, under-the-hood diagrams, system design breakdowns, tricky code, starter templates and a prerequisite map.",
};

export default async function LibraryPage() {
  const kinds = await getLibraryKinds();
  const count = new Map(kinds.map((k) => [k.kind, k.count]));
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <span>Library</span>
      </nav>
      <h1 className="page-title mt-4">Library</h1>
      <p className="page-lead">
        Reference material that cuts across sections. Every entry follows a fixed format and links to the official
        docs.
      </p>
      <LibraryGrid count={count} />
    </div>
  );
}
