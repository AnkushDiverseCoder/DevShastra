import { entryMetadata, entryStaticParams, LibraryEntryPage } from "@/components/library/Library";

type Props = PageProps<"/errors/[slug]">;

export const generateStaticParams = () => entryStaticParams("errors");
export const generateMetadata = ({ params }: Props) => entryMetadata("errors", params);

export default function Page({ params }: Props) {
  return <LibraryEntryPage kind="errors" params={params} />;
}
