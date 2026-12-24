import { BookOpen, GitBranch } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { GitVisualizer } from "@/components/git/GitVisualizer";
import { Skeleton } from "@/components/Skeleton";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, ButtonLink, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "Git visualizer",
  description: "Type real Git commands and watch commits, branches, the staging area and GitHub change, with guided lessons.",
};

export default function GitVisualizerPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Git and GitHub", href: "/git" }, { label: "Visualizer" }]} />}
        icon={
          <span className="section-icon large reveal">
            <GitBranch size={26} aria-hidden />
          </span>
        }
        title="Git visualizer"
        lead="Type Git commands and watch commits, branches and files change. Nothing touches a real repository."
        actions={
          <ButtonLink href="/git" icon={<BookOpen size={16} aria-hidden />}>
            Cheat sheet
          </ButtonLink>
        }
      />
      <div className="container-ds page-body">
        <Suspense fallback={<Skeleton />}>
          <GitVisualizer />
        </Suspense>
        <SourcesNote
          sources={[
            { title: "Git reference", url: "https://git-scm.com/docs" },
            { title: "GitHub CLI manual", url: "https://cli.github.com/manual/" },
          ]}
        />
      </div>
    </>
  );
}
