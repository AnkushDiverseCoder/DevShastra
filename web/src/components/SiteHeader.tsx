import Link from "next/link";

import { getSections } from "@/lib/api";
import { SITE } from "@/lib/labels";

import { AccountButton } from "./learn/AccountButton";
import { HeaderSearch } from "./HeaderSearch";
import { MainNav } from "./MainNav";
import { SectionSwitcher } from "./SectionSwitcher";
import { ThemeToggle } from "./ThemeToggle";
import { IconLink } from "./ui";

function GithubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

const REPO = "https://github.com/AnkushDiverseCoder/DevShastra";

export function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-mark" aria-hidden>
        शा
      </span>
      <span className="brand-name">{SITE.name}</span>
      <span className="sr-only"> home</span>
    </Link>
  );
}

/** Top band (brand, section switcher, search, theme, GitHub) and the pill navigation row. */
export async function SiteHeader() {
  const sections = await getSections();
  return (
    <header className="site-header">
      <div className="topbar">
        <div className="container-ds topbar-row">
          <Brand />
          <span className="vdivider topbar-divider" aria-hidden />
          <SectionSwitcher
            sections={sections.map((s) => ({ slug: s.slug, title: s.title, icon: s.icon, topics: s.topicCount }))}
          />
          <div className="ml-auto flex items-center gap-2.5">
            <HeaderSearch />
            <ThemeToggle />
            <AccountButton />
            <IconLink href={REPO} label="DevShastra on GitHub" className="topbar-repo">
              <GithubMark />
            </IconLink>
          </div>
        </div>
      </div>
      <div className="navrow">
        <div className="container-ds">
          <MainNav />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container-ds footer-row">
        <div className="flex items-center gap-3">
          <Brand />
          <span className="hidden text-sm text-muted sm:inline">{SITE.tagline}</span>
        </div>
        <p className="text-sm text-muted">
          Open source. Code under{" "}
          <a href={`${REPO}/blob/main/LICENSE`} className="footer-link">
            MIT
          </a>
          , content under{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="footer-link" rel="license">
            CC BY-SA 4.0
          </a>
          . Content is AI-assisted, with its sources linked. Progress stays in your browser.
        </p>
      </div>
    </footer>
  );
}
