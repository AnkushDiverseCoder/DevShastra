import Link from "next/link";
import type { ReactNode } from "react";

import { IconTile, type Tone } from "./IconTile";

/** List row: tinted icon tile, title, one-line detail and an action word on the right. */
export function AlertRow({
  href,
  icon,
  tone = "violet",
  title,
  detail,
  action = "View",
}: {
  href: string;
  icon: ReactNode;
  tone?: Tone;
  title: ReactNode;
  detail?: ReactNode;
  action?: string;
}) {
  return (
    <Link href={href} className="alert-row">
      <IconTile tone={tone}>{icon}</IconTile>
      <span className="min-w-0">
        <span className="alert-title block">{title}</span>
        {detail ? <span className="alert-detail block">{detail}</span> : null}
      </span>
      <span className="alert-action">{action}</span>
    </Link>
  );
}
