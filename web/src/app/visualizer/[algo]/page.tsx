import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { Visualizer } from "@/components/visualizer/Visualizer";
import { renderCode } from "@/lib/mdx";
import { ALGORITHMS, findAlgorithm } from "@/lib/visualizer/algorithms";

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
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/visualizer">DSA visualizer</Link>{" "}
        <span aria-hidden>›</span> <span>{algo.title}</span>
      </nav>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="badge badge-type">{algo.category}</span>
        <span className="chip">Time {algo.time}</span>
        <span className="chip">Space {algo.space}</span>
      </div>
      <h1 className="page-title mt-3">{algo.title}</h1>
      <p className="page-lead">{algo.summary}</p>
      {algo.docs ? (
        <a href={algo.docs.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm underline">
          <ExternalLink size={14} aria-hidden /> {algo.docs.title}
        </a>
      ) : null}
      <div className="mt-6">
        <Visualizer slug={algo.slug} code={code} />
      </div>
    </div>
  );
}
