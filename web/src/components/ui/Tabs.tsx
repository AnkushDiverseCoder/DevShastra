import Link from "next/link";

import { cn } from "./cn";

export type TabLink = { href: string; label: string; count?: number };

/** Underline tabs made of links. `active` is the href of the current tab. Anchor hrefs (#x) work too. */
export function UnderlineTabs({ tabs, active, label }: { tabs: TabLink[]; active?: string; label: string }) {
  return (
    <nav className="ul-tabs" aria-label={label}>
      {tabs.map((t) => {
        const current = t.href === active;
        const cls = cn("ul-tab", current && "active");
        const body = (
          <>
            {t.label}
            {t.count !== undefined ? <span className="ml-1.5 text-faint tabular">{t.count}</span> : null}
          </>
        );
        return t.href.startsWith("#") ? (
          <a key={t.href} href={t.href} className={cls} aria-current={current ? "page" : undefined}>
            {body}
          </a>
        ) : (
          <Link key={t.href} href={t.href} className={cls} aria-current={current ? "page" : undefined}>
            {body}
          </Link>
        );
      })}
    </nav>
  );
}
