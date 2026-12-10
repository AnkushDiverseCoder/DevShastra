import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "./cn";

/** White rounded surface. `interactive` adds hover lift and a light sweep. */
export function Card({
  interactive,
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div className={cn("card", interactive && "card-interactive shine", className)} {...rest}>
      {children}
    </div>
  );
}

/** Card title row: title (and optional subtitle) on the left, actions on the right. */
export function CardHeader({ title, sub, action, id }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="card-head">
      <div className="min-w-0">
        <h2 className="card-title" id={id}>
          {title}
        </h2>
        {sub ? <p className="card-sub">{sub}</p> : null}
      </div>
      {action ? <div className="flex flex-none items-center gap-2">{action}</div> : null}
    </div>
  );
}
