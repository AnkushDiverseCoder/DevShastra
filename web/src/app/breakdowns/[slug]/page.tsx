import { entryMetadata, entryStaticParams, LibraryEntryPage } from "@/components/library/Library";

type Props = PageProps<"/breakdowns/[slug]">;

export const generateStaticParams = () => entryStaticParams("breakdowns");
export const generateMetadata = ({ params }: Props) => entryMetadata("breakdowns", params);

export default function Page({ params }: Props) {
  return <LibraryEntryPage kind="breakdowns" params={params} />;
}
