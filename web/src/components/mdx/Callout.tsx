import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import type { ReactNode } from "react";

const KINDS = {
  tip: { icon: Lightbulb, label: "Tip" },
  info: { icon: Info, label: "Note" },
  warn: { icon: AlertTriangle, label: "Watch out" },
} as const;

export function Callout({ type = "info", children }: { type?: string; children?: ReactNode }) {
  const kind = KINDS[type as keyof typeof KINDS] ?? KINDS.info;
  const Icon = kind.icon;
  return (
    <aside className={`callout callout-${type in KINDS ? type : "info"}`}>
      <div className="callout-title">
        <Icon size={16} aria-hidden />
        {kind.label}
      </div>
      <div className="callout-body">{children}</div>
    </aside>
  );
}
