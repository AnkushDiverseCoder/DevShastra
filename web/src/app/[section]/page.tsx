import { BookOpen, ChevronRight, NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProgressBar, ProgressValue, StatusBadge } from "@/components/progress/Progress";
import { RelatedEntries } from "@/components/library/Library";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { ButtonLink, EmptyState, PageHeader, Stat, StatStrip, UnderlineTabs } from "@/components/ui";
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

  const questions = section.topics.reduce((n, t) => n + t.questionCounts.total, 0);
  const minutes = section.topics.reduce((n, t) => n + t.readMinutes, 0);
  const first = section.topics[0];

  return (
    <>
      <PageHeader
        eyebrow={
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Dashboard</Link> <ChevronRight size={14} aria-hidden /> <span>Section {section.position}</span>
          </nav>
        }
        icon={
          <span className="section-icon large reveal">
            <SectionIcon name={section.icon} size={26} />
          </span>
        }
        title={section.title}
        lead={section.tagline}
        actions={
          first ? (
            <ButtonLink href={`/${section.slug}/${first.slug}`} variant="dark" icon={<BookOpen size={17} aria-hidden />} prefetch>
              Start reading
            </ButtonLink>
          ) : null
        }
        tabs={
          <UnderlineTabs
            label="Section"
            active="#topics"
            tabs={[
              { href: "#topics", label: "Topics", count: section.topics.length },
              ...(section.library?.length ? [{ href: "#section-library", label: "From the library", count: section.library.length }] : []),
            ]}
          />
        }
      />

      {section.topics.length > 0 ? (
        <StatStrip label="Section in numbers">
          <Stat label="Topics" value={section.topics.length} foot="each complete before it appears" />
          <Stat label="Questions" value={questions} foot="with answers and docs links" />
          <Stat label="Reading time" value={minutes} rest=" min" foot="lessons only, questions extra" />
          <div className="stat">
            <p className="stat-label">Your progress</p>
            <ProgressValue keys={keys} />
          </div>
        </StatStrip>
      ) : null}

      <div className="container-ds page-body">
        {section.topics.length === 0 ? (
          <EmptyState icon={<NotebookPen size={26} className="text-[var(--primary)]" aria-hidden />} title="Topics are being written">
            <strong>Quality over quantity:</strong> a topic appears here only when it is complete.
          </EmptyState>
        ) : (
          <section id="topics" aria-label="Topics">
            <div className="mb-5">
              <ProgressBar keys={keys} label="Section progress" ticks={56} />
            </div>
            <div className="topic-table-head" aria-hidden>
              <span>#</span>
              <span>Topic</span>
              <span className="topic-cell-wide">Read</span>
              <span className="topic-cell-wide">Questions</span>
              <span>Status</span>
            </div>
            <ol className="topic-list stagger">
              {section.topics.map((t, i) => (
                <li key={t.slug}>
                  <Link href={`/${section.slug}/${t.slug}`} className="topic-row" prefetch>
                    <span className="topic-index">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0">
                      <span className="topic-title">
                        {t.title}
                        {t.status === "DRAFT" ? <span className="badge badge-draft ml-2 align-middle">Draft</span> : null}
                      </span>
                      <span className="topic-summary">{t.summary.replace(/`/g, "")}</span>
                    </span>
                    <span className="topic-cell topic-cell-wide">{t.readMinutes} min</span>
                    <span className="topic-cell topic-cell-wide">{t.questionCounts.total}</span>
                    <span>
                      <StatusBadge topicKey={`${section.slug}/${t.slug}`} />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        <RelatedEntries entries={section.library ?? []} title="From the library" id="section-library" />
      </div>
    </>
  );
}
