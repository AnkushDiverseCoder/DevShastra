import { ArrowLeft, ArrowRight, ChevronRight, Download, ExternalLink, FileText, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { StatusPicker } from "@/components/progress/Progress";
import { Questions } from "@/components/questions/Questions";
import { RelatedEntries } from "@/components/library/Library";
import { Skeleton } from "@/components/Skeleton";
import { ButtonLink, IconLink, PageHeader, SegmentBar, Stat, StatStrip, UnderlineTabs } from "@/components/ui";
import { getQuestions, getSitemap, getTopic, PLACEHOLDER } from "@/lib/api";
import { renderMdx } from "@/lib/mdx";

type Props = PageProps<"/[section]/[topic]">;

export async function generateStaticParams() {
  const { topics } = await getSitemap();
  return topics.length > 0
    ? topics.map((t) => ({ section: t.sectionSlug, topic: t.slug }))
    : [{ section: PLACEHOLDER, topic: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, topic } = await params;
  const data = topic === PLACEHOLDER ? null : await getTopic(section, topic);
  return data ? { title: `${data.title} · ${data.sectionTitle}`, description: data.summary.replace(/`/g, "") } : {};
}

export default function TopicPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <TopicView params={props.params} />
    </Suspense>
  );
}

async function TopicView({ params }: Pick<Props, "params">) {
  const { section, topic: slug } = await params;
  if (slug === PLACEHOLDER) notFound();
  const [topic, questions] = await Promise.all([getTopic(section, slug), getQuestions(section, slug)]);
  if (!topic) notFound();
  const lesson = await renderMdx(topic.lessonMdx);
  const key = `${topic.sectionSlug}/${topic.slug}`;
  const c = topic.questionCounts;

  const tabs = [
    { href: "#lesson", label: "Lesson" },
    { href: "#questions", label: "Questions", count: c.total },
    ...(topic.projects.length > 0 ? [{ href: "#projects-title", label: "Mini projects", count: topic.projects.length }] : []),
    ...(topic.library.length > 0 ? [{ href: "#library-title", label: "See also", count: topic.library.length }] : []),
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Dashboard</Link> <ChevronRight size={14} aria-hidden />
            <Link href={`/${topic.sectionSlug}`}>{topic.sectionTitle}</Link> <ChevronRight size={14} aria-hidden />
            <span>{topic.title}</span>
          </nav>
        }
        title={topic.title}
        badge={topic.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : undefined}
        lead={topic.summary.replace(/`/g, "")}
        actions={
          <div className="flex items-center gap-2 no-print">
            {topic.hasCheatsheet ? (
              <ButtonLink href={`/${key}/cheatsheet`} variant="secondary" icon={<FileText size={17} aria-hidden />} prefetch>
                Cheat sheet
              </ButtonLink>
            ) : null}
            <IconLink href={`/api/download/topic/${key}`} label="Download all code (ZIP)" download>
              <Download size={18} aria-hidden />
            </IconLink>
            <PrintButton className="icon-btn">
              <Printer size={18} aria-hidden />
              <span className="sr-only">Save as PDF</span>
            </PrintButton>
          </div>
        }
        tabs={<UnderlineTabs label="On this page" tabs={tabs} active="#lesson" />}
      />

      <StatStrip label="Topic in numbers">
        <Stat label="Reading time" value={topic.readMinutes} rest=" min" foot="then the questions" />
        <Stat label="Questions" value={c.total} foot={`${c.medium} medium · ${c.hard} hard · ${c.advanced} advanced`} />
        <Stat label="Official docs" value={topic.docs.length} foot="every answer links to one" />
        <div className="stat stat-wide no-print">
          <p className="stat-label">Your status</p>
          <div className="mt-3">
            <StatusPicker topicKey={key} compact={false} />
          </div>
        </div>
      </StatStrip>

      <div className="container-ds page-body">
      <div className="topic-layout">
        <article className="min-w-0">
          <div className="prose-ds" id="lesson">
            {lesson}
          </div>

          <section className="mt-16" aria-labelledby="questions-title" id="questions">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="questions-title" className="section-heading mb-1 text-[1.45rem]">
                  Interview questions
                </h2>
                <p className="text-sm text-muted">Try each one before you open the answer.</p>
              </div>
            </div>
            <Questions questions={questions} />
          </section>

          {topic.projects.length > 0 ? (
            <section className="mt-14" aria-labelledby="projects-title">
              <h2 id="projects-title" className="section-heading">
                Mini projects
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {topic.projects.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/projects/${p.slug}`} className="project-card">
                      <span className="project-title">{p.title}</span>
                      <span className="text-sm text-muted">{p.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <RelatedEntries entries={topic.library} title="See also" id="library-title" />

          <nav className="pager no-print" aria-label="Topic navigation">
            {topic.prev ? (
              <Link href={`/${topic.prev.sectionSlug}/${topic.prev.slug}`} className="pager-link" prefetch>
                <ArrowLeft size={16} aria-hidden />
                <span>
                  <span className="pager-label">Previous</span>
                  {topic.prev.title}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {topic.next ? (
              <Link href={`/${topic.next.sectionSlug}/${topic.next.slug}`} className="pager-link next" prefetch>
                <span>
                  <span className="pager-label">Next</span>
                  {topic.next.title}
                </span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            ) : null}
          </nav>
        </article>

        <aside className="topic-aside no-print" aria-label="Topic tools">
          {c.total > 0 ? (
            <div className="aside-block">
              <h2 className="aside-title">Question mix</h2>
              <div className="px-1 pb-1 seg-compact">
                <SegmentBar
                  label="Questions by difficulty"
                  parts={[
                    { label: "Medium", value: c.medium },
                    { label: "Hard", value: c.hard },
                    { label: "Advanced", value: c.advanced },
                  ]}
                />
              </div>
            </div>
          ) : null}
          <div className="aside-block">
            <h2 className="aside-title">Tools</h2>
            {topic.hasCheatsheet ? (
              <Link href={`/${key}/cheatsheet`} className="aside-link" prefetch>
                <FileText size={16} aria-hidden /> Cheat sheet
              </Link>
            ) : null}
            <a href={`/api/download/topic/${key}`} className="aside-link" download>
              <Download size={16} aria-hidden /> Download all code (ZIP)
            </a>
            <PrintButton>
              <Printer size={16} aria-hidden /> Save as PDF
            </PrintButton>
          </div>
          <div className="aside-block">
            <h2 className="aside-title">Official docs</h2>
            {topic.docs.map((d) => (
              <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className="aside-link">
                <ExternalLink size={16} aria-hidden /> <span className="min-w-0">{d.title}</span>
              </a>
            ))}
          </div>
          {topic.prerequisites.length > 0 ? (
            <div className="aside-block">
              <h2 className="aside-title">Read first</h2>
              {topic.prerequisites.map((p) => (
                <Link key={p.slug} href={`/${p.sectionSlug}/${p.slug}`} className="aside-link">
                  {p.title}
                </Link>
              ))}
            </div>
          ) : null}
        </aside>
      </div>
      </div>
    </>
  );
}
