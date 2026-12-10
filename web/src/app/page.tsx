import { ArrowRight, BookOpenCheck, FileQuestion, Sparkles } from "lucide-react";
import Link from "next/link";

import { LibraryGrid } from "@/components/library/LibraryGrid";
import { ProgressBar, ProgressMeter, ProgressTransfer, ProgressValue } from "@/components/progress/Progress";
import { SectionIcon } from "@/components/SectionIcon";
import { AlertRow, ButtonLink, Card, CardHeader, Legend, SegmentBar, Stat, StatStrip, StatusPill } from "@/components/ui";
import { getLibraryKinds, getProjects, getSection, getSections, getSitemap } from "@/lib/api";
import { SITE } from "@/lib/labels";

export default async function HomePage() {
  const [sections, sitemap, kinds, projects] = await Promise.all([
    getSections(),
    getSitemap(),
    getLibraryKinds(),
    getProjects(),
  ]);
  const details = await Promise.all(sections.filter((s) => s.topicCount > 0).map((s) => getSection(s.slug)));
  const topics = details.flatMap((d) => (d ? d.topics.map((t) => ({ ...t, sectionSlug: d.slug, sectionTitle: d.title })) : []));
  const questionsBySection = new Map(details.map((d) => [d?.slug, d?.topics.reduce((n, t) => n + t.questionCounts.total, 0) ?? 0]));
  const mix = topics.reduce(
    (m, t) => ({ medium: m.medium + t.questionCounts.medium, hard: m.hard + t.questionCounts.hard, advanced: m.advanced + t.questionCounts.advanced }),
    { medium: 0, hard: 0, advanced: 0 },
  );
  const totalQuestions = mix.medium + mix.hard + mix.advanced;
  const libraryCount = kinds.reduce((n, k) => n + k.count, 0);
  const allKeys = sitemap.topics.map((t) => `${t.sectionSlug}/${t.slug}`);
  const keysBySection = new Map<string, string[]>();
  for (const t of sitemap.topics) {
    keysBySection.set(t.sectionSlug, [...(keysBySection.get(t.sectionSlug) ?? []), `${t.sectionSlug}/${t.slug}`]);
  }
  const firstSection = sections.find((s) => s.topicCount > 0) ?? sections[0];

  return (
    <>
      {/* Hero */}
      <section className="container-ds hero">
        <div className="hero-copy">
          <div className="reveal">
            <StatusPill tone="violet" live>
              Free and open source · no sign-up
            </StatusPill>
          </div>
          <h1 className="hero-title reveal" style={{ "--i": 1 } as React.CSSProperties}>
            Core se production tak.
            <span className="hero-title-soft"> Ek jagah, poori depth.</span>
          </h1>
          <p className="hero-lead reveal" style={{ "--i": 2 } as React.CSSProperties}>
            Every topic from scratch to internals, 50 interview questions each with answers, cheat sheets and
            production-grade code you can download. Every answer links to the official docs.
          </p>
          <div className="mt-7 flex flex-wrap gap-3 reveal" style={{ "--i": 3 } as React.CSSProperties}>
            {firstSection ? (
              <ButtonLink href={`/${firstSection.slug}`} variant="dark" icon={<Sparkles size={17} aria-hidden />} prefetch>
                Start with {firstSection.title}
              </ButtonLink>
            ) : null}
            <ButtonLink href="/projects" variant="secondary">
              Browse projects
            </ButtonLink>
          </div>
        </div>

        <Card className="hero-card reveal" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="stat-label">Your progress</p>
              <ProgressValue keys={allKeys} />
            </div>
            <StatusPill tone="muted">Saved in this browser</StatusPill>
          </div>
          <div className="mt-5">
            <ProgressBar keys={allKeys} label="All topics" ticks={36} />
          </div>
          <div className="mt-4 border-t border-[var(--border)] pt-3">
            <ProgressTransfer />
          </div>
        </Card>
      </section>

      {/* Numbers */}
      <div className="mt-10">
        <StatStrip label="DevShastra in numbers">
          <Stat label="Sections" value={sections.length} foot={`${details.length} with topics so far`} />
          <Stat label="Topics" value={topics.length} foot="scratch to internals, each with a cheat sheet" />
          <Stat
            label="Interview questions"
            value={totalQuestions.toLocaleString("en-IN")}
            foot="medium · hard · advanced, with docs links"
          />
          <Stat label="Library and projects" value={libraryCount} rest={` + ${projects.length}`} foot="entries + downloadable projects" />
        </StatStrip>
      </div>

      <div className="container-ds page-body">
        <div className="dash-grid">
          {/* Sections table */}
          <Card className="reveal-scroll" id="sections">
            <CardHeader
              title="Sections"
              sub="Pick a section; your progress fills the meter."
              action={<span className="text-sm text-muted">{sections.length} sections</span>}
            />
            {sections.length === 0 ? (
              <p className="text-muted">Content is loading. Refresh in a moment.</p>
            ) : (
              <div className="table-scroll">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th scope="col">Section</th>
                      <th scope="col">Topics</th>
                      <th scope="col" className="hidden md:table-cell">
                        Your progress
                      </th>
                      <th scope="col" className="num">
                        Questions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sections.map((s) => {
                      const keys = keysBySection.get(s.slug) ?? [];
                      const q = questionsBySection.get(s.slug) ?? 0;
                      return (
                        <tr key={s.slug} className="row-link">
                          <td>
                            <Link href={`/${s.slug}`} className="flex items-center gap-3 font-medium" prefetch>
                              <span className="icon-tile sm" aria-hidden>
                                <SectionIcon name={s.icon} size={16} />
                              </span>
                              <span className="truncate">{s.title}</span>
                            </Link>
                          </td>
                          <td className="whitespace-nowrap text-muted tabular-nums">
                            {s.topicCount > 0 ? (
                              <span className="inline-flex items-center gap-1.5 text-[var(--primary)]">
                                <BookOpenCheck size={15} aria-hidden /> {s.topicCount}
                              </span>
                            ) : (
                              <span className="badge badge-soon">Soon</span>
                            )}
                          </td>
                          <td className="hidden w-[42%] md:table-cell">
                            {keys.length > 0 ? <ProgressMeter keys={keys} label={`${s.title} progress`} /> : <span className="text-faint text-sm">Being written</span>}
                          </td>
                          <td className="num">{q > 0 ? q : <span className="text-faint">—</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid content-start gap-5">
            {/* Question mix */}
            <Card className="reveal-scroll">
              <CardHeader title="Question mix" sub="Every topic: 15 medium, 20 hard, 15 advanced." />
              {totalQuestions > 0 ? (
                <SegmentBar
                  label="Questions by difficulty"
                  parts={[
                    { label: "Medium", value: mix.medium },
                    { label: "Hard", value: mix.hard },
                    { label: "Advanced", value: mix.advanced },
                  ]}
                />
              ) : (
                <p className="text-muted">Questions are being written.</p>
              )}
              <div className="mt-5 flex flex-wrap gap-4">
                <Legend color="var(--primary-solid)">Medium</Legend>
                <Legend color="var(--primary-2)">Hard</Legend>
                <Legend color="var(--primary-3)">Advanced</Legend>
              </div>
            </Card>

            {/* Latest topics */}
            <Card className="reveal-scroll">
              <CardHeader title="Latest topics" sub="Newest first." />
              <div className="grid gap-2.5 stagger">
                {topics.length === 0 ? <p className="text-muted">Topics are being written.</p> : null}
                {topics
                  .slice(-4)
                  .reverse()
                  .map((t) => (
                    <AlertRow
                      key={`${t.sectionSlug}/${t.slug}`}
                      href={`/${t.sectionSlug}/${t.slug}`}
                      icon={<FileQuestion size={18} />}
                      tone={t.status === "DRAFT" ? "amber" : "green"}
                      title={t.title}
                      detail={`${t.sectionTitle} · ${t.readMinutes} min · ${t.questionCounts.total} questions`}
                      action="Read"
                    />
                  ))}
              </div>
            </Card>
          </div>
        </div>

        <section className="mt-12" aria-labelledby="library-title">
          <div className="mb-1 flex items-end justify-between gap-4">
            <div>
              <h2 id="library-title" className="section-heading mb-0">
                Library and tools
              </h2>
              <p className="text-sm text-muted">Reference material that cuts across sections.</p>
            </div>
            <Link href="/library" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--primary)]">
              All of it <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
          <LibraryGrid count={new Map(kinds.map((k) => [k.kind, k.count]))} />
        </section>

        <p className="mt-10 text-center text-sm text-faint">{SITE.tagline}</p>
      </div>
    </>
  );
}
