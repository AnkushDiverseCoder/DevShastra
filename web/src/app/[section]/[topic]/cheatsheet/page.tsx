import { ArrowLeft, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { Skeleton } from "@/components/Skeleton";
import { getCheatsheet, getSitemap, PLACEHOLDER } from "@/lib/api";
import { SITE } from "@/lib/labels";
import { renderMdx } from "@/lib/mdx";

type Props = PageProps<"/[section]/[topic]/cheatsheet">;

export async function generateStaticParams() {
  const { topics } = await getSitemap();
  return topics.length > 0
    ? topics.map((t) => ({ section: t.sectionSlug, topic: t.slug }))
    : [{ section: PLACEHOLDER, topic: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section, topic } = await params;
  const data = topic === PLACEHOLDER ? null : await getCheatsheet(section, topic);
  return data ? { title: `${data.title} cheat sheet` } : {};
}

export default function CheatsheetPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <CheatsheetView params={props.params} />
    </Suspense>
  );
}

async function CheatsheetView({ params }: Pick<Props, "params">) {
  const { section, topic } = await params;
  if (topic === PLACEHOLDER) notFound();
  const sheet = await getCheatsheet(section, topic);
  if (!sheet) notFound();
  const body = await renderMdx(sheet.cheatsheetMdx);

  return (
    <div className="container-ds cheatsheet-page py-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/${sheet.sectionSlug}/${sheet.slug}`} className="btn-ghost">
          <ArrowLeft size={14} aria-hidden /> Back to the topic
        </Link>
        <PrintButton className="btn-secondary">
          <Printer size={14} aria-hidden /> Save as PDF
        </PrintButton>
      </div>
      <header className="sheet-header">
        <p className="sheet-kicker">
          {sheet.sectionTitle} · Cheat sheet
        </p>
        <h1 className="sheet-title">{sheet.title}</h1>
        <p className="sheet-brand">
          {SITE.name} · {SITE.tagline}
        </p>
      </header>
      <div className="prose-ds sheet-prose">{body}</div>
      {sheet.docs.length > 0 ? (
        <footer className="sheet-footer">
          Official docs:{" "}
          {sheet.docs.map((d, i) => (
            <span key={d.url}>
              {i > 0 ? " · " : ""}
              <a href={d.url} target="_blank" rel="noopener noreferrer">
                {d.title}
              </a>
            </span>
          ))}
        </footer>
      ) : null}
    </div>
  );
}
