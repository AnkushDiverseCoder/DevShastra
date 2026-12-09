import Link from "next/link";

import { LibraryGrid } from "@/components/library/LibraryGrid";
import { ProgressBar, ProgressTransfer } from "@/components/progress/Progress";
import { SectionIcon } from "@/components/SectionIcon";
import { getLibraryKinds, getSections, getSitemap } from "@/lib/api";
import { SITE } from "@/lib/labels";

export default async function HomePage() {
  const [sections, sitemap, kinds] = await Promise.all([getSections(), getSitemap(), getLibraryKinds()]);
  const allKeys = sitemap.topics.map((t) => `${t.sectionSlug}/${t.slug}`);
  const keysBySection = new Map<string, string[]>();
  for (const t of sitemap.topics) {
    keysBySection.set(t.sectionSlug, [...(keysBySection.get(t.sectionSlug) ?? []), `${t.sectionSlug}/${t.slug}`]);
  }

  return (
    <>
      <section className="hero ink">
        <div className="container-ds py-14 sm:py-20">
          <p className="eyebrow">{SITE.tagline}</p>
          <h1 className="hero-title">
            Core se production tak.
            <br />
            <span className="text-accent">Ek jagah, poori depth.</span>
          </h1>
          <p className="hero-lead">
            An organised library for developers: every topic from scratch to internals, the top Medium, Hard and
            Advanced interview questions with answers, eye-catching cheat sheets and production-grade code you can
            download and plug in. Every answer links to the official docs.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/java-core" className="btn-primary" prefetch>
              Start with Java Core
            </Link>
            <Link href="/projects" className="btn-secondary">
              Browse projects
            </Link>
          </div>
        </div>
      </section>

      <section className="container-ds py-10" aria-labelledby="progress-title">
        <div className="panel">
          <h2 id="progress-title" className="sr-only">
            Your progress
          </h2>
          <ProgressBar keys={allKeys} label="Overall progress" />
          <div className="mt-4">
            <ProgressTransfer />
          </div>
          <p className="mt-2 text-xs text-muted">Progress is saved in this browser only. No account needed.</p>
        </div>
      </section>

      <section id="sections" className="container-ds pb-16" aria-labelledby="sections-title">
        <h2 id="sections-title" className="section-heading">
          Sections
        </h2>
        {sections.length === 0 ? (
          <p className="text-muted">Content is loading. Refresh in a moment.</p>
        ) : (
          <ol className="section-grid">
            {sections.map((s) => {
              const keys = keysBySection.get(s.slug) ?? [];
              return (
                <li key={s.slug}>
                  <Link href={`/${s.slug}`} className="section-card" prefetch>
                    <div className="flex items-start gap-3">
                      <span className="section-icon">
                        <SectionIcon name={s.icon} />
                      </span>
                      <div className="min-w-0">
                        <p className="section-number">Section {s.position}</p>
                        <h3 className="section-title">{s.title}</h3>
                      </div>
                    </div>
                    <p className="section-tagline">{s.tagline}</p>
                    <div className="mt-auto pt-4">
                      {s.topicCount > 0 ? (
                        <ProgressBar keys={keys} label={`${s.topicCount} topic${s.topicCount === 1 ? "" : "s"}`} />
                      ) : (
                        <span className="badge badge-soon">Coming soon</span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="container-ds pb-16" aria-labelledby="library-title">
        <h2 id="library-title" className="section-heading">
          Library
        </h2>
        <LibraryGrid count={new Map(kinds.map((k) => [k.kind, k.count]))} />
      </section>
    </>
  );
}
