"use client";

import { Code2, GitBranch, GitFork, GraduationCap, LayoutGrid, LayoutTemplate, Library, Package, PlayCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const ITEMS = [
  { href: "/", label: "Dashboard", Icon: LayoutGrid },
  { href: "/learn", label: "Learn", Icon: GraduationCap, also: ["/me"] },
  { href: "/library", label: "Library", Icon: Library, also: ["/compare", "/errors", "/internals", "/breakdowns"] },
  { href: "/projects", label: "Projects", Icon: Package },
  { href: "/templates", label: "Templates", Icon: LayoutTemplate },
  { href: "/visualizer", label: "Visualizer", Icon: PlayCircle },
  { href: "/git", label: "Git", Icon: GitBranch },
  { href: "/tricky-code", label: "Tricky code", Icon: Code2 },
  { href: "/map", label: "Map", Icon: GitFork },
];

/**
 * Main navigation as pill tabs; the current page's pill is lavender.
 * The pathname is read inside Suspense so pages with dynamic params can still prerender;
 * the fallback is the same nav with no active pill.
 */
export function MainNav() {
  return (
    <Suspense fallback={<Pills path={null} />}>
      <LiveNav />
    </Suspense>
  );
}

function LiveNav() {
  return <Pills path={usePathname()} />;
}

function Pills({ path }: { path: string | null }) {
  return (
    <nav className="pill-nav" aria-label="Main">
      {ITEMS.map(({ href, label, Icon, also }) => {
        const active =
          path !== null &&
          (href === "/" ? path === "/" : [href, ...(also ?? [])].some((p) => path === p || path.startsWith(p + "/")));
        return (
          <Link key={href} href={href} className="pill" aria-current={active ? "page" : undefined} prefetch>
            <Icon size={18} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
