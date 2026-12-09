import { LibraryListPage, libraryMetadata } from "@/components/library/Library";

export const metadata = libraryMetadata("compare");

export default function Page() {
  return <LibraryListPage kind="compare" />;
}
