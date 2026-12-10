import type { ReactNode } from "react";

/**
 * Big page title with actions on the right and optional underline tabs below
 * (the "Finances" header pattern).
 */
export function PageHeader({
  title,
  eyebrow,
  lead,
  icon,
  actions,
  tabs,
  badge,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  lead?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  tabs?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="container-ds">
        {eyebrow ? <div className="page-eyebrow reveal">{eyebrow}</div> : null}
        <div className="page-head-row">
          <div className="flex min-w-0 items-start gap-4">
            {icon}
            <div className="min-w-0">
              <h1 className="page-title reveal" style={{ "--i": 1 } as React.CSSProperties}>
                {title}
                {badge ? <span className="ml-3 inline-flex align-middle">{badge}</span> : null}
              </h1>
              {lead ? (
                <p className="page-lead reveal" style={{ "--i": 2 } as React.CSSProperties}>
                  {lead}
                </p>
              ) : null}
            </div>
          </div>
          {actions ? <div className="page-actions reveal" style={{ "--i": 2 } as React.CSSProperties}>{actions}</div> : null}
        </div>
        {tabs ? <div className="mt-6">{tabs}</div> : null}
      </div>
    </header>
  );
}
