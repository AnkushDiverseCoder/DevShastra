import { LibraryListPage, libraryMetadata } from "@/components/library/Library";

export const metadata = libraryMetadata("internals");

export default function Page() {
  return <LibraryListPage kind="internals" />;
}
