import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader, Stat, StatStrip } from "@/components/ui";
import { Visualizer } from "@/components/visualizer/Visualizer";
import { renderCode } from "@/lib/mdx";
import { ALGORITHMS, findAlgorithm } from "@/lib/visualizer/algorithms";
import { firstSentence } from "@/lib/text";

type Props = PageProps<"/visualizer/[algo]">;

export function generateStaticParams() {
  return ALGORITHMS.map((a) => ({ algo: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const algo = findAlgorithm((await params).algo);
  return algo ? { title: `${algo.title} · visualizer`, description: algo.summary } : {};
}

export default function AlgorithmPage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <AlgorithmView params={params} />
    </Suspense>
  );
}

async function AlgorithmView({ params }: Pick<Props, "params">) {
  const algo = findAlgorithm((await params).algo);
  if (!algo) notFound();
  const code = await renderCode(algo.code, "java");
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Library", href: "/library" },
              { label: "DSA visualizer", href: "/visualizer" },
              { label: algo.title },
            ]}
          />
        }
        title={algo.title}
        lead={firstSentence(algo.summary)}
        actions={
          algo.docs ? (
            <a href={algo.docs.url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
              <ExternalLink size={17} aria-hidden /> {algo.docs.title}
            </a>
          ) : null
        }
      />
      <StatStrip label="Algorithm details">
        <Stat label="Category" value={algo.category} />
        <Stat label="Time" value={algo.time} />
        <Stat label="Space" value={algo.space} foot="extra memory" />
      </StatStrip>
      <div className="container-ds page-body">
        <Visualizer slug={algo.slug} code={code} />
        <SourcesNote sources={algo.docs ? [algo.docs] : []} />
      </div>
    </>
  );
}
