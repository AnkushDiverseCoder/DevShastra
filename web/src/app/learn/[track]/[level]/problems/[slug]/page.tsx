import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LevelGate } from "@/components/learn/LevelGate";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { ProblemWorkspace } from "@/components/learn/ProblemWorkspace";
import { parseResultText, SqlResultTable } from "@/components/learn/SqlResultTable";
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

/** How the REST sandbox (public/runner/rest-mock.mjs) behaves; the same for every REST problem. */
const REST_API = `\`https://api.devshastra.test\` is a practice API that runs in your browser. Each test gives it different data, shown as **API data** in the examples.

- \`GET /<list>\` returns one page: \`{"data": [...], "next": "<URL>"}\`. \`next\` is the full URL of the next page, or \`null\` on the last one. A page can be empty.
- \`GET /<list>?field=value\` keeps only the items whose field equals the value. \`next\` keeps the filter.
- \`GET /<list>/<id>\` returns one item, or status 404 with \`{"error": "not found"}\`.
- A list the problem does not mention may not exist: unknown paths answer 404 with \`{"error": "no such endpoint"}\`.
- Some lists have sublists, \`GET /<list>/<id>/<sublist>\`, paged the same way. The problem says which.
- It may answer 429 (with a \`Retry-After\` header) or 503. Asking again works.
- Only \`GET\` works, no other host can be reached, and each run may send at most 2000 requests unless the problem says fewer.

Use \`fetch\` with \`await\` in JavaScript or TypeScript, and \`requests\` in Python (\`get\`, \`.status_code\`, \`.json()\`, \`.headers\`, \`.raise_for_status()\`).`;

async function ProblemView({ params }: Pick<Props, "params">) {
  const { track: trackSlug, level, slug } = await params;
  if (trackSlug === PLACEHOLDER) notFound();
  const [problem, track] = await Promise.all([getProblem(trackSlug, level, slug), getTrack(trackSlug)]);
  const levelDetail = track?.levels.find((l) => l.level === level);
  if (!problem || !track || !levelDetail) notFound();
  const base = `/learn/${track.slug}/${level}`;

  const sql = problem.sql;
  const rest = problem.kind === "rest";
  const [statement, inputFormat, outputFormat, hints, approach, examples, schema, check, restApi] = await Promise.all([
    renderMarkdown(problem.statement),
    problem.inputFormat ? renderMarkdown(problem.inputFormat) : null,
    renderMarkdown(problem.outputFormat),
    Promise.all(problem.hints.map((h) => renderMarkdown(h))),
    renderMarkdown(problem.approach),
    Promise.all(
      problem.examples.map(async (ex) => ({
        test: ex.test,
        input: await renderCode(ex.input.replace(/\n+$/, ""), sql ? "sql" : rest ? "json" : "text"),
        output: sql ? (
          <SqlResultTable columns={sql.columns} rows={parseResultText(ex.output)} label={`Expected result of example test ${ex.test}`} />
        ) : (
          await renderCode(ex.output, "text")
        ),
        explanation: ex.explanation ? await renderMarkdown(ex.explanation) : null,
      })),
    ),
    sql ? renderCode(sql.schema, "sql") : null,
    sql?.check ? renderCode(sql.check, "sql") : null,
    rest ? renderMarkdown(REST_API) : null,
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

            {restApi ? (
              <>
                <h2 className="problem-heading">About the API</h2>
                <div className="prose-ds">{restApi}</div>
              </>
            ) : null}
            {schema ? (
              <>
                <h2 className="problem-heading">Tables</h2>
                {schema}
              </>
            ) : null}
            {inputFormat ? (
              <>
                <h2 className="problem-heading">{sql ? "Data" : "Input"}</h2>
                <div className="prose-ds">{inputFormat}</div>
              </>
            ) : null}
            <h2 className="problem-heading">{sql ? "Result" : "Output"}</h2>
            <div className="prose-ds">{outputFormat}</div>
            {check ? (
              <>
                <p className="run-label">After your statements, this query shows the result</p>
                {check}
              </>
            ) : null}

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
                <p className="run-label">{sql ? "Test data" : rest ? "API data" : "Input"}</p>
                {ex.input}
                <p className="run-label">{sql ? "Expected result" : "Output"}</p>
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
          <LevelGate
            track={problem.track}
            level={problem.level}
            checkpointLevels={(track?.levels ?? []).filter((l) => l.checkpoint).map((l) => l.level)}
          >
            <ProblemWorkspace problem={problem} hints={hints} approach={approach} />
          </LevelGate>
        </div>
      </div>
    </>
  );
}
