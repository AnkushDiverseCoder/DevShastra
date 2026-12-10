import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "./cn";

type Common = { label: string; count?: number; size?: "md" | "sm"; children: ReactNode; className?: string };

/** Square, bordered icon button (search, theme, export). `label` is required for screen readers. */
export function IconButton({
  label,
  count,
  size = "md",
  children,
  className,
  type = "button",
  ...rest
}: Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button type={type} aria-label={label} title={label} className={cn("icon-btn", size === "sm" && "sm", className)} {...rest}>
      {children}
      {count ? <span className="count-badge">{count > 99 ? "99+" : count}</span> : null}
    </button>
  );
}

/** Icon button that navigates. External links open in a new tab. */
export function IconLink({ label, count, size = "md", children, className, href, download }: Common & { href: string; download?: boolean }) {
  const cls = cn("icon-btn", size === "sm" && "sm", className);
  const badge = count ? <span className="count-badge">{count}</span> : null;
  if (href.startsWith("http")) {
    return (
      <a href={href} aria-label={label} title={label} className={cls} target="_blank" rel="noopener noreferrer">
        {children}
        {badge}
      </a>
    );
  }
  if (download || href.startsWith("/api/")) {
    return (
      <a href={href} aria-label={label} title={label} className={cls} download={download}>
        {children}
        {badge}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={label} title={label} className={cls}>
      {children}
      {badge}
    </Link>
  );
}
