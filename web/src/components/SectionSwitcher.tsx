"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

import { SectionIcon } from "./SectionIcon";

type Item = { slug: string; title: string; icon: string; topics: number };

/** "Westside clinic ▾" style switcher: shows the current section and lists all of them. */
export function SectionSwitcher({ sections }: { sections: Item[] }) {
  // Pathname is read inside Suspense so routes with dynamic params can still prerender.
  return (
    <Suspense fallback={<Switcher sections={sections} path="" />}>
      <LiveSwitcher sections={sections} />
    </Suspense>
  );
}

function LiveSwitcher({ sections }: { sections: Item[] }) {
  return <Switcher sections={sections} path={usePathname()} />;
}

function Switcher({ sections, path }: { sections: Item[]; path: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const first = path.split("/")[1] ?? "";
  const current = sections.find((s) => s.slug === first);

  // Close on navigation, outside click and Escape.
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [path]);
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (sections.length === 0) return null;
  return (
    <details ref={ref} className="dropdown">
      <summary className="dropdown-trigger">
        <span className="sr-only">Section: </span>
        <span className="switcher-icon" aria-hidden>
          <SectionIcon name={current?.icon ?? "book"} size={17} />
        </span>
        <span className="switcher-label">{current?.title ?? "All sections"}</span>
        <ChevronDown size={17} className="chev" aria-hidden />
      </summary>
      <div className="dropdown-menu" role="menu">
        {sections.map((s) => (
          <Link
            key={s.slug}
            href={`/${s.slug}`}
            className="dropdown-item"
            role="menuitem"
            aria-current={s.slug === first ? "page" : undefined}
          >
            <span className="icon-tile sm" aria-hidden>
              <SectionIcon name={s.icon} size={16} />
            </span>
            <span className="truncate">{s.title}</span>
            <span className="meta">{s.topics > 0 ? `${s.topics} topic${s.topics === 1 ? "" : "s"}` : "soon"}</span>
          </Link>
        ))}
      </div>
    </details>
  );
}
