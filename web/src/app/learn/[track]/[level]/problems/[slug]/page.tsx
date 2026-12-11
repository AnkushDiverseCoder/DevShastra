import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { NoticeBar } from "@/components/learn/NoticeBar";
import { ProblemWorkspace } from "@/components/learn/ProblemWorkspace";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { PLACEHOLDER } from "@/lib/api";
import { getProblem, getTrack, getTracks } from "@/lib/learn/api";
import { renderCode, renderMarkdown } from "@/lib/mdx";

type Props = PageProps<"/learn/[track]/[level]/problems/[slug]">;

const DIFFICULTY: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

export async function generateStaticParams() {
  const tracks = await getTracks();
  const details = await Promise.all(tracks.filter((t) => t.problems > 0).map((t) => getTrack(t.slug)));
  const params = details.flatMap((t) =>
    t ? t.levels.flatMap((l) => l.problems.map((p) => ({ track: t.slug, level: l.level, slug: p.slug }))) : [],
  );
  return params.length > 0 ? params : [{ track: PLACEHOLDER, level: PLACEHOLDER, slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { track, level, slug } = await params;
  const p = track === PLACEHOLDER ? null : await getProblem(track, level, slug);
  return p ? { title: `${p.title} · Problems`, description: p.summary } : {};
}

export default function ProblemPage(props: Props) {
  return (
    <Suspense fallback={<Skeleton />}>
      <ProblemView params={props.params} />
    </Suspense>
  );
}

async function ProblemView({ params }: Pick<Props, "params">) {
  const { track: trackSlug, level, slug } = await params;
  if (trackSlug === PLACEHOLDER) notFound();
  const [problem, track] = await Promise.all([getProblem(trackSlug, level, slug), getTrack(trackSlug)]);
  const levelDetail = track?.levels.find((l) => l.level === level);
  if (!problem || !track || !levelDetail) notFound();
  const base = `/learn/${track.slug}/${level}`;

  const [statement, inputFormat, outputFormat, hints, approach, examples] = await Promise.all([
    renderMarkdown(problem.statement),
    renderMarkdown(problem.inputFormat),
    renderMarkdown(problem.outputFormat),
    Promise.all(problem.hints.map((h) => renderMarkdown(h))),
    renderMarkdown(problem.approach),
    Promise.all(
      problem.examples.map(async (ex) => ({
        test: ex.test,
        input: await renderCode(ex.input.replace(/\n+$/, ""), "text"),
        output: await renderCode(ex.output, "text"),
        explanation: ex.explanation ? await renderMarkdown(ex.explanation) : null,
      })),
    ),
  ]);

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: "Learn", href: "/learn" },
              { label: track.title, href: `/learn/${track.slug}` },
              { label: levelDetail.label, href: base },
              { label: "Problems" },
            ]}
          />
        }
        title={problem.title}
        lead={problem.summary}
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <div className="problem-layout">
          <article className="problem-statement" aria-label="Problem statement">
            <p className="problem-meta">
              <span className={`difficulty difficulty-${problem.difficulty}`}>{DIFFICULTY[problem.difficulty]}</span>
              {problem.tags.map((t) => (
                <span key={t} className="problem-tag">
                  {t}
                </span>
              ))}
              {problem.review === "needs-human-review" ? <span className="review-badge">Needs review</span> : null}
            </p>
            <div className="prose-ds">{statement}</div>

            <h2 className="problem-heading">Input</h2>
            <div className="prose-ds">{inputFormat}</div>
            <h2 className="problem-heading">Output</h2>
            <div className="prose-ds">{outputFormat}</div>

            {problem.constraints.length > 0 ? (
              <>
                <h2 className="problem-heading">Constraints</h2>
                <ul className="constraint-list">
                  {problem.constraints.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </>
            ) : null}

            {examples.map((ex, i) => (
              <section key={ex.test} aria-labelledby={`example-${i + 1}`}>
                <h2 id={`example-${i + 1}`} className="problem-heading">
                  Example {i + 1}
                </h2>
                <p className="run-label">Input</p>
                {ex.input}
                <p className="run-label">Output</p>
                {ex.output}
                {ex.explanation ? <div className="prose-ds mt-2">{ex.explanation}</div> : null}
              </section>
            ))}

            {problem.docs.length > 0 ? (
              <>
                <h2 className="problem-heading">Docs</h2>
                <ul className="docs-list">
                  {problem.docs.map((d) => (
                    <li key={d.url}>
                      <a href={d.url} target="_blank" rel="noreferrer">
                        {d.title} <ExternalLink size={13} aria-hidden />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </article>
          <ProblemWorkspace problem={problem} hints={hints} approach={approach} />
        </div>
      </div>
    </>
  );
}
