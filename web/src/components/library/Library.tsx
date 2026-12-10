import { ArrowUpRight, ExternalLink, NotebookPen, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { SectionIcon } from "@/components/SectionIcon";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, EmptyState, PageHeader, Stat, StatStrip, UnderlineTabs } from "@/components/ui";
import { getEntry, getLibrary, getLibraryKinds, getSitemap, PLACEHOLDER } from "@/lib/api";
import { LIBRARIES } from "@/lib/labels";
import { renderMdx } from "@/lib/mdx";
import { ENTRY_KINDS, type EntryKind, type EntrySummary } from "@/lib/types";
import { firstSentence } from "@/lib/text";

/**
 * Shared pages for the four libraries (/compare, /errors, /internals, /breakdowns).
 * Each route file is a few lines that call these with its kind.
 */

export function libraryMetadata(kind: EntryKind): Metadata {
  return { title: LIBRARIES[kind].label, description: LIBRARIES[kind].blurb };
}

/** Underline tabs that switch between the four libraries. */
async function LibraryTabs({ active }: { active: EntryKind }) {
  const kinds = await getLibraryKinds();
  const count = new Map(kinds.map((k) => [k.kind, k.count]));
  return (
    <UnderlineTabs
      label="Libraries"
      active={`/${active}`}
      tabs={ENTRY_KINDS.map((k) => ({ href: `/${k}`, label: LIBRARIES[k].label, count: count.get(k) ?? 0 }))}
    />
  );
}

export async function LibraryListPage({ kind }: { kind: EntryKind }) {
  const meta = LIBRARIES[kind];
  const list = await getLibrary(kind);
  const entries = list?.entries ?? [];
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: meta.label }]} />}
        icon={
          <span className="section-icon large reveal">
            <SectionIcon name={meta.icon} size={26} />
          </span>
        }
        title={meta.label}
        tabs={<LibraryTabs active={kind} />}
      />
      <div className="container-ds page-body">
        {entries.length === 0 ? (
          <EmptyState icon={<NotebookPen size={26} className="text-[var(--primary)]" aria-hidden />} title="Entries are being written">
            {meta.empty}
          </EmptyState>
        ) : (
          <ul className="grid gap-4 stagger sm:grid-cols-2">
            {entries.map((e) => (
              <li key={e.slug}>
                <EntryCard entry={e} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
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

  const updated = new Date(entry.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" });

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[{ label: "Library", href: "/library" }, { label: meta.label, href: `/${kind}` }, { label: entry.title }]}
          />
        }
        title={entry.title}
        badge={entry.status === "DRAFT" ? <span className="badge badge-draft">Draft</span> : undefined}
        lead={firstSentence(entry.summary)}
        actions={
          <div className="flex items-center gap-2 no-print">
            <PrintButton className="icon-btn">
              <Printer size={18} aria-hidden />
              <span className="sr-only">Save as PDF</span>
            </PrintButton>
          </div>
        }
      />

      <StatStrip label="Entry details">
        <Stat label="Type" value={meta.label} foot="fixed format for every entry" />
        <Stat label="Official docs" value={entry.docs.length} foot="linked on the right" />
        {entry.relatedTopics.length > 0 ? (
          <Stat label="Related topics" value={entry.relatedTopics.length} foot="read these for the full picture" />
        ) : null}
        <Stat label="Updated" value={updated} />
      </StatStrip>

      <div className="container-ds page-body">
      <div className="topic-layout">
        <article className="min-w-0">
          {entry.tags.length > 0 ? (
            <div className="mb-6 flex flex-wrap items-center gap-1.5">
              {entry.tags.map((t) => (
                <span key={t} className="chip">
                  #{t}
                </span>
              ))}
            </div>
          ) : null}
          <div className="prose-ds">{body}</div>
        </article>
        <aside className="topic-aside no-print" aria-label="Entry tools">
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
    </>
  );
}
