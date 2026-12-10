import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

export type Crumb = { label: string; href?: string };

/** "Dashboard › Library › X vs Y". The last crumb is the current page and is not a link. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const all: Crumb[] = [{ label: "Dashboard", href: "/" }, ...items];
  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      {all.map((c, i) => (
        <Fragment key={`${i}-${c.label}`}>
          {i > 0 ? <ChevronRight size={14} aria-hidden /> : null}
          {c.href && i < all.length - 1 ? <Link href={c.href}>{c.label}</Link> : <span aria-current={i === all.length - 1 ? "page" : undefined}>{c.label}</span>}
        </Fragment>
      ))}
    </nav>
  );
}
