import { Download, Gauge } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader, Stat, StatStrip } from "@/components/ui";
import { getProject, getSitemap, PLACEHOLDER } from "@/lib/api";
import { renderMdx } from "@/lib/mdx";
import { linksIn, stackSources } from "@/lib/sources";
import { firstSentence } from "@/lib/text";

type Props = PageProps<"/projects/[slug]">;

export async function generateStaticParams() {
  const { projects } = await getSitemap();
  return projects.length > 0 ? projects.map((slug) => ({ slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = slug === PLACEHOLDER ? null : await getProject(slug);
  return data ? { title: data.title, description: data.summary } : {};
}

export default function ProjectPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <ProjectView params={props.params} />
    </Suspense>
  );
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function ProjectView({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  if (slug === PLACEHOLDER) notFound();
  const project = await getProject(slug);
  if (!project) notFound();
  const readme = await renderMdx(project.readmeMdx);

  const isTemplate = project.kind === "TEMPLATE";
  const LEVEL: Record<string, string> = { MEDIUM: "Medium", HARD: "Hard", ADVANCED: "Advanced" };

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              ...(isTemplate
                ? [{ label: "Library", href: "/library" }, { label: "Starter templates", href: "/templates" }]
                : [{ label: "Projects", href: "/projects" }]),
              { label: project.title },
            ]}
          />
        }
        title={project.title}
        lead={firstSentence(project.summary)}
        actions={
          project.codeSizeBytes > 0 ? (
            <a href={`/api/download/project/${project.slug}`} className="btn-dark no-print" download>
              <Download size={17} aria-hidden /> Download ZIP
            </a>
          ) : null
        }
      />

      <StatStrip label="Project details">
        <Stat label="Level" value={LEVEL[project.level] ?? project.level} foot={isTemplate ? "starting point" : "build it yourself first"} />
        <Stat
          label="Source code"
          value={project.codeSizeBytes > 0 ? formatSize(project.codeSizeBytes) : "Soon"}
          foot={project.codeSizeBytes > 0 ? "ZIP, MIT licence" : "being prepared"}
        />
        <Stat label="Stack" value={project.stack.length} foot={project.stack.slice(0, 3).join(" · ")} />
        {project.relatedTopics.length > 0 ? (
          <Stat label="Related topics" value={project.relatedTopics.length} foot="read these first" />
        ) : null}
      </StatStrip>

      <div className="container-ds page-body">
      <div className="topic-layout">
        <article className="min-w-0">
          {project.tags.length > 0 ? (
            <div className="mb-5 flex flex-wrap items-center gap-1.5">
              {project.tags.map((t) => (
                <span key={t} className="chip">
                  #{t}
                </span>
              ))}
            </div>
          ) : null}
          {project.scaleTarget ? (
            <p className="scale-target mb-8">
              <Gauge size={16} aria-hidden />{" "}
              <span>
                <strong>Design target:</strong> {project.scaleTarget}
              </span>
            </p>
          ) : null}
          <div className="prose-ds">{readme}</div>
          <SourcesNote sources={[...linksIn(project.readmeMdx), ...stackSources(project.stack)]} />
        </article>
        <aside className="topic-aside" aria-label="Project tools">
          <div className="aside-block">
            <h2 className="aside-title">Stack</h2>
            <div className="flex flex-wrap gap-1.5">
              {project.stack.map((s) => (
                <span key={s} className="chip">
                  {s}
                </span>
              ))}
            </div>
          </div>
          {project.relatedTopics.length > 0 ? (
            <div className="aside-block">
              <h2 className="aside-title">Related topics</h2>
              {project.relatedTopics.map((t) => (
                <Link key={`${t.sectionSlug}/${t.slug}`} href={`/${t.sectionSlug}/${t.slug}`} className="aside-link">
                  {t.title}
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
