import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProgressBar, StatusDot } from "@/components/progress/Progress";
import { RelatedEntries } from "@/components/library/Library";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { getSection, getSections, PLACEHOLDER } from "@/lib/api";

export async function generateStaticParams() {
  const sections = await getSections();
  return sections.length > 0 ? sections.map((s) => ({ section: s.slug })) : [{ section: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/[section]">): Promise<Metadata> {
  const { section } = await params;
  const data = section === PLACEHOLDER ? null : await getSection(section);
  return data ? { title: data.title, description: data.tagline } : {};
}

export default function SectionPage(props: PageProps<"/[section]">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <SectionView params={props.params} />
    </Suspense>
  );
}

async function SectionView({ params }: Pick<PageProps<"/[section]">, "params">) {
  const { section: slug } = await params;
  if (slug === PLACEHOLDER) notFound();
  const section = await getSection(slug);
  if (!section) notFound();
  const keys = section.topics.map((t) => `${section.slug}/${t.slug}`);

  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <span>{section.title}</span>
      </nav>
      <header className="mt-4 flex items-start gap-4">
        <span className="section-icon large">
          <SectionIcon name={section.icon} size={28} />
        </span>
        <div>
          <p className="section-number">Section {section.position}</p>
          <h1 className="page-title">{section.title}</h1>
          <p className="page-lead">{section.tagline}</p>
        </div>
      </header>

      {section.topics.length === 0 ? (
        <div className="panel mt-8">
          <p>
            Topics for this section are being written. <strong>Quality over quantity:</strong> a topic appears here only
            when it is complete.
          </p>
        </div>
      ) : (
        <>
          <div className="panel mt-8">
            <ProgressBar keys={keys} label="Section progress" />
          </div>
          <ol className="topic-list mt-6">
            {section.topics.map((t, i) => (
              <li key={t.slug}>
                <Link href={`/${section.slug}/${t.slug}`} className="topic-row" prefetch>
                  <StatusDot topicKey={`${section.slug}/${t.slug}`} />
                  <span className="topic-index">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="topic-title">
                      {t.title}
                      {t.status === "DRAFT" ? <span className="badge badge-draft ml-2">Draft</span> : null}
                    </span>
                    <span className="topic-summary">{t.summary.replace(/`/g, "")}</span>
                  </span>
                  <span className="topic-meta">
                    <span>{t.readMinutes} min</span>
                    <span>{t.questionCounts.total} Qs</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}

      <RelatedEntries entries={section.library ?? []} title="From the library" id="section-library" />
    </div>
  );
}
