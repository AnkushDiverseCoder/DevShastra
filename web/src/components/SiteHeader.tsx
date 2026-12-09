import Link from "next/link";

import { SITE } from "@/lib/labels";

import { HeaderSearch } from "./HeaderSearch";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="site-header ink">
      <div className="container-ds flex h-14 items-center gap-4">
        <Link href="/" className="brand" aria-label={`${SITE.name} home`}>
          <span className="brand-mark" aria-hidden>
            शा
          </span>
          <span className="brand-name">
            Dev<span>Shastra</span>
          </span>
        </Link>
        <nav className="ml-2 hidden items-center gap-1 text-sm sm:flex" aria-label="Main">
          <Link href="/#sections" className="nav-link">
            Sections
          </Link>
          <Link href="/library" className="nav-link">
            Library
          </Link>
          <Link href="/projects" className="nav-link">
            Projects
          </Link>
          <Link href="/map" className="nav-link">
            Map
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <HeaderSearch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer ink">
      <div className="container-ds flex flex-col gap-2 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p>
          <strong>{SITE.name}</strong> · {SITE.tagline}
        </p>
        <p className="text-muted">
          Open source: code under{" "}
          <a href="https://github.com/AnkushDiverseCoder/DevShastra/blob/main/LICENSE" className="underline">
            MIT
          </a>
          , content under{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className="underline" rel="license">
            CC BY-SA 4.0
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
