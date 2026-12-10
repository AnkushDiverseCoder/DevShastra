import { ArrowUpRight, ExternalLink, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { getEntry, getLibrary, getSitemap, PLACEHOLDER } from "@/lib/api";
import { LIBRARIES } from "@/lib/labels";
import { renderMdx } from "@/lib/mdx";
import type { EntryKind, EntrySummary } from "@/lib/types";

/**
 * Shared pages for the four libraries (/compare, /errors, /internals, /breakdowns).
 * Each route file is a few lines that call these with its kind.
 */

export function libraryMetadata(kind: EntryKind): Metadata {
  return { title: LIBRARIES[kind].label, description: LIBRARIES[kind].blurb };
}

export async function LibraryListPage({ kind }: { kind: EntryKind }) {
  const meta = LIBRARIES[kind];
  const list = await getLibrary(kind);
  const entries = list?.entries ?? [];
  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/library">Library</Link>{" "}
        <span aria-hidden>›</span> <span>{meta.label}</span>
      </nav>
      <header className="mt-4 flex items-start gap-4">
        <span className="section-icon large">
          <SectionIcon name={meta.icon} size={28} />
        </span>
        <div>
          <h1 className="page-title">{meta.label}</h1>
          <p className="page-lead">{meta.blurb}</p>
        </div>
      </header>
      {entries.length === 0 ? (
        <p className="mt-8 text-muted">{meta.empty}</p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {entries.map((e) => (
            <li key={e.slug}>
              <EntryCard entry={e} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EntryCard({ entry, showKind = false }: { entry: EntrySummary; showKind?: boolean }) {
  return (
    <Link href={`/${entry.kind}/${entry.slug}`} className="project-card shine h-full" prefetch>
      {showKind || entry.status === "DRAFT" ? (
        <span className="flex flex-wrap items-center gap-2">
          {showKind ? <span className="badge badge-type">{LIBRARIES[entry.kind].label}</span> : null}
          {entry.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : null}
        </span>
      ) : null}
      <span className="project-title">{entry.title}</span>
      <span className="text-sm text-muted">{entry.summary}</span>
      <span className="card-foot">
        <span className="flex flex-wrap gap-1.5">
          {entry.tags.map((t) => (
            <span key={t} className="chip">
              #{t}
            </span>
          ))}
        </span>
        <span className="go" aria-hidden><ArrowUpRight size={16} /></span>
      </span>
    </Link>
  );
}

/** Entries linked from topic and section pages. */
export function RelatedEntries({ entries, title, id }: { entries: EntrySummary[]; title: string; id: string }) {
  if (entries.length === 0) return null;
  return (
    <section className="mt-14" aria-labelledby={id}>
      <h2 id={id} className="section-heading">
        {title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {entries.map((e) => (
          <li key={`${e.kind}/${e.slug}`}>
            <EntryCard entry={e} showKind />
          </li>
        ))}
      </ul>
    </section>
  );
}

type SlugParams = Promise<{ slug: string }>;

export async function entryStaticParams(kind: EntryKind) {
  const { entries } = await getSitemap();
  const slugs = entries.filter((p) => p.startsWith(kind + "/")).map((p) => p.slice(kind.length + 1));
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: PLACEHOLDER }];
}

export async function entryMetadata(kind: EntryKind, params: SlugParams): Promise<Metadata> {
  const { slug } = await params;
  const data = slug === PLACEHOLDER ? null : await getEntry(kind, slug);
  return data ? { title: data.title, description: data.summary } : {};
}

export function LibraryEntryPage({ kind, params }: { kind: EntryKind; params: SlugParams }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <EntryView kind={kind} params={params} />
    </Suspense>
  );
}

async function EntryView({ kind, params }: { kind: EntryKind; params: SlugParams }) {
  const { slug } = await params;
  if (slug === PLACEHOLDER) notFound();
  const entry = await getEntry(kind, slug);
  if (!entry) notFound();
  const body = await renderMdx(entry.bodyMdx);
  const meta = LIBRARIES[kind];

  return (
    <div className="container-ds py-10">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link> <span aria-hidden>›</span> <Link href="/library">Library</Link>{" "}
        <span aria-hidden>›</span> <Link href={`/${kind}`}>{meta.label}</Link> <span aria-hidden>›</span>{" "}
        <span>{entry.title}</span>
      </nav>
      <div className="topic-layout mt-6">
        <article className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-type">{meta.label}</span>
            {entry.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : null}
            {entry.tags.map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
          </div>
          <h1 className="page-title mt-3">{entry.title}</h1>
          <p className="page-lead">{entry.summary}</p>
          <p className="mt-3 text-sm text-muted">
            Updated {new Date(entry.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
          </p>
          <div className="prose-ds mt-8">{body}</div>
        </article>
        <aside className="topic-aside no-print" aria-label="Entry tools">
          <div className="aside-block">
            <h2 className="aside-title">Tools</h2>
            <PrintButton>
              <Printer size={15} aria-hidden /> Save as PDF
            </PrintButton>
          </div>
          <div className="aside-block">
            <h2 className="aside-title">Official docs</h2>
            {entry.docs.map((d) => (
              <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className="aside-link">
                <ExternalLink size={15} aria-hidden /> {d.title}
              </a>
            ))}
          </div>
          {entry.relatedTopics.length > 0 ? (
            <div className="aside-block">
              <h2 className="aside-title">Related topics</h2>
              {entry.relatedTopics.map((t) => (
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
