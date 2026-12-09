import { Download, Gauge } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/Skeleton";
import { getProject, getSitemap, PLACEHOLDER } from "@/lib/api";
import { renderMdx } from "@/lib/mdx";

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

  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> {project.kind === "TEMPLATE" ? (
          <Link href="/templates">Starter templates</Link>
        ) : (
          <Link href="/projects">Projects</Link>
        )}{" "}
        <span aria-hidden>›</span> <span>{project.title}</span>
      </nav>
      <div className="topic-layout mt-6">
        <article className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge badge-${project.level.toLowerCase()}`}>{project.level.toLowerCase()}</span>
            {project.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : null}
            {project.tags.map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
          </div>
          <h1 className="page-title mt-3">{project.title}</h1>
          <p className="page-lead">{project.summary}</p>
          {project.scaleTarget ? (
            <p className="scale-target mt-4">
              <Gauge size={16} aria-hidden /> <span>{project.scaleTarget}</span>
            </p>
          ) : null}
          <div className="prose-ds mt-8">{readme}</div>
        </article>
        <aside className="topic-aside" aria-label="Project tools">
          <div className="aside-block">
            <h2 className="aside-title">Source code</h2>
            {project.codeSizeBytes > 0 ? (
              <a href={`/api/download/project/${project.slug}`} className="btn-primary w-full justify-center" download>
                <Download size={16} aria-hidden /> Download ZIP ({formatSize(project.codeSizeBytes)})
              </a>
            ) : (
              <p className="text-sm text-muted">Code is being prepared.</p>
            )}
          </div>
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
  );
}
