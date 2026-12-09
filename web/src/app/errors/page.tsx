import { LibraryListPage, libraryMetadata } from "@/components/library/Library";

export const metadata = libraryMetadata("errors");

export default function Page() {
  return <LibraryListPage kind="errors" />;
}
