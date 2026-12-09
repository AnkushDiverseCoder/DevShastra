import { entryMetadata, entryStaticParams, LibraryEntryPage } from "@/components/library/Library";

type Props = PageProps<"/internals/[slug]">;

export const generateStaticParams = () => entryStaticParams("internals");
export const generateMetadata = ({ params }: Props) => entryMetadata("internals", params);

export default function Page({ params }: Props) {
  return <LibraryEntryPage kind="internals" params={params} />;
}
