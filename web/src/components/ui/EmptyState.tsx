import type { ReactNode } from "react";

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <p className="font-semibold text-[var(--fg)]">{title}</p>
      {children ? <div className="max-w-md text-sm">{children}</div> : null}
    </div>
  );
}
