import { ArrowLeft, Printer } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PrintButton } from "@/components/PrintButton";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, ButtonLink, PageHeader } from "@/components/ui";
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

  const topicHref = `/${sheet.sectionSlug}/${sheet.slug}`;

  return (
    <>
      <div className="no-print">
        <PageHeader
          eyebrow={
            <Breadcrumbs
              items={[
                { label: sheet.sectionTitle, href: `/${sheet.sectionSlug}` },
                { label: sheet.title, href: topicHref },
                { label: "Cheat sheet" },
              ]}
            />
          }
          title={`${sheet.title} cheat sheet`}
          lead="The whole topic on one page, for revision before an interview. Save it as a PDF to print or keep offline."
          actions={
            <>
              <ButtonLink href={topicHref} variant="secondary" icon={<ArrowLeft size={17} aria-hidden />}>
                Back to the topic
              </ButtonLink>
              <PrintButton className="btn-dark">
                <Printer size={17} aria-hidden /> Save as PDF
              </PrintButton>
            </>
          }
        />
      </div>
    <div className="container-ds cheatsheet-page page-body">
      {/* Shown only when printing: the branded header of the PDF. */}
      <header className="sheet-header print-only">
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
    </>
  );
}
