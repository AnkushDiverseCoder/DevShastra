import { PenLine, Timer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { MockHistory } from "@/components/learn/MockHistory";
import { NoticeBar } from "@/components/learn/NoticeBar";
import { Skeleton } from "@/components/Skeleton";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { getMocks } from "@/lib/learn/api";
import { marksText } from "@/lib/learn/mocks";

export const metadata: Metadata = {
  title: "Mock tests",
  description: "Timed mock tests with section timers, negative marking and a full review.",
};

export default function MocksPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <MocksView />
    </Suspense>
  );
}

async function MocksView() {
  const mocks = await getMocks();
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: "Mock tests" }]} />}
        title="Mock tests"
        lead="Timed like the real exam. Reviewed question by question."
      />
      <div className="container-ds page-body">
        <NoticeBar />
        <div className="study-links">
          <Link href="/learn/mocks/compose" className="btn-dark btn-sm">
            <PenLine size={15} aria-hidden /> Build your own mock
          </Link>
        </div>
        {mocks.length === 0 ? <p className="text-muted">No mock tests yet.</p> : null}
        <ul className="section-grid">
          {mocks.map((m) => (
            <li key={m.slug}>
              <Link href={`/learn/mocks/${m.slug}`} className="section-card">
                <span className="track-card-head">
                  <span className="section-icon">
                    <Timer size={20} aria-hidden />
                  </span>
                  <span className="text-sm text-muted">{m.trackTitle}</span>
                </span>
                <span className="section-title mt-3">{m.title}</span>
                <span className="section-tagline">{m.summary}</span>
                <span className="track-levels">
                  {m.sections.map((s) => (
                    <span key={s.title} className="level-chip has-content">
                      {s.title}
                      {s.minutes ? ` · ${s.minutes} min` : ""}
                    </span>
                  ))}
                </span>
                <span className="card-foot">
                  {m.questions} questions{m.problems ? ` + ${m.problems} problems` : ""} · {m.minutes} min · {marksText(m.maxScore)} marks
                  {m.negative > 0 ? ` · −${marksText(m.negative)} per wrong answer` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <MockHistory />
      </div>
    </>
  );
}
