import { ArrowLeft, ArrowRight, Download, ExternalLink, FileText, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { StatusPicker } from "@/components/progress/Progress";
import { Questions } from "@/components/questions/Questions";
import { RelatedEntries } from "@/components/library/Library";
import { Skeleton } from "@/components/Skeleton";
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

  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span>{" "}
        <Link href={`/${topic.sectionSlug}`}>{topic.sectionTitle}</Link> <span aria-hidden>›</span>{" "}
        <span>{topic.title}</span>
      </nav>

      <div className="topic-layout mt-6">
        <article className="min-w-0">
          <header>
            <h1 className="page-title">
              {topic.title}
              {topic.status === "DRAFT" ? <span className="badge badge-draft ml-3 align-middle">Draft</span> : null}
            </h1>
            <p className="page-lead">{topic.summary.replace(/`/g, "")}</p>
            <p className="mt-3 text-sm text-muted">
              {topic.readMinutes} min read · {c.total} questions ({c.medium} medium · {c.hard} hard · {c.advanced}{" "}
              advanced)
            </p>
            <div className="mt-5 no-print">
              <StatusPicker topicKey={key} />
            </div>
          </header>

          <div className="prose-ds mt-8">{lesson}</div>

          <section className="mt-14" aria-labelledby="questions-title">
            <h2 id="questions-title" className="section-heading">
              Interview questions
            </h2>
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
          <div className="aside-block">
            <h2 className="aside-title">Tools</h2>
            {topic.hasCheatsheet ? (
              <Link href={`/${key}/cheatsheet`} className="aside-link" prefetch>
                <FileText size={15} aria-hidden /> Cheat sheet
              </Link>
            ) : null}
            <a href={`/api/download/topic/${key}`} className="aside-link" download>
              <Download size={15} aria-hidden /> Download all code (ZIP)
            </a>
            <PrintButton>
              <Printer size={15} aria-hidden /> Save as PDF
            </PrintButton>
          </div>
          <div className="aside-block">
            <h2 className="aside-title">Official docs</h2>
            {topic.docs.map((d) => (
              <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className="aside-link">
                <ExternalLink size={15} aria-hidden /> {d.title}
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
  );
}
