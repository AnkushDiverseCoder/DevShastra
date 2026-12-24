import { GitBranch, PlayCircle } from "lucide-react";
import type { Metadata } from "next";

import { CheatSheet } from "@/components/git/CheatSheet";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, ButtonLink, PageHeader, Stat, StatStrip } from "@/components/ui";
import { ENTRY_COUNT, GROUPS, RECIPES } from "@/lib/git/cheatsheet";
import { SCENARIOS } from "@/lib/git/scenarios";

export const metadata: Metadata = {
  title: "Git and GitHub cheat sheet",
  description: "Every Git and GitHub command you need, in plain words, with links to the official docs and a visualizer to try them.",
};

export default function GitPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Library", href: "/library" }, { label: "Git and GitHub" }]} />}
        icon={
          <span className="section-icon large reveal">
            <GitBranch size={26} aria-hidden />
          </span>
        }
        title="Git and GitHub"
        lead="Every command in one line, with a link to the official docs."
        actions={
          <ButtonLink href="/git/visualizer" variant="dark" icon={<PlayCircle size={16} aria-hidden />}>
            Open the visualizer
          </ButtonLink>
        }
      />
      <StatStrip label="Cheat sheet in numbers">
        <Stat label="Commands" value={ENTRY_COUNT} foot={`${GROUPS.length} groups`} />
        <Stat label="Recipes" value={RECIPES.length} foot="step-by-step fixes" />
        <Stat label="Visual lessons" value={SCENARIOS.length} foot="run them in the visualizer" />
      </StatStrip>
      <div className="container-ds page-body">
        <CheatSheet />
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
