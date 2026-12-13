import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { MockRunner } from "@/components/learn/MockRunner";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getMock, getMocks } from "@/lib/learn/api";
import { marksText } from "@/lib/learn/mocks";

type Props = PageProps<"/learn/mocks/[slug]">;

export async function generateStaticParams() {
  const mocks = await getMocks();
  return mocks.length > 0 ? mocks.map((m) => ({ slug: m.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const m = slug === PLACEHOLDER ? null : await getMock(slug);
  return m ? { title: m.title, description: m.summary || undefined } : {};
}

export default function MockPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <MockPageView params={props.params} />
    </Suspense>
  );
}

async function MockPageView({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  if (slug === PLACEHOLDER || slug.startsWith("c-")) notFound();
  const view = await getMock(slug);
  if (!view) notFound();
  const questions = view.sections.reduce((n, s) => n + s.questions.length, 0);
  const problems = view.sections.reduce((n, s) => n + s.problems.length, 0);
  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: "Mock tests", href: "/learn/mocks" },
              { label: view.title },
            ]}
          />
        }
        title={view.title}
        lead={`${questions} questions${problems ? ` + ${problems} problems` : ""} · ${view.minutes} min · ${marksText(view.maxScore)} marks`}
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <MockRunner view={view} />
      </div>
    </>
  );
}
