import { LibraryListPage, libraryMetadata } from "@/components/library/Library";

export const metadata = libraryMetadata("breakdowns");

export default function Page() {
  return <LibraryListPage kind="breakdowns" />;
}
