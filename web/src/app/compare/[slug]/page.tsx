import { entryMetadata, entryStaticParams, LibraryEntryPage } from "@/components/library/Library";

type Props = PageProps<"/compare/[slug]">;

export const generateStaticParams = () => entryStaticParams("compare");
export const generateMetadata = ({ params }: Props) => entryMetadata("compare", params);

export default function Page({ params }: Props) {
  return <LibraryEntryPage kind="compare" params={params} />;
}
