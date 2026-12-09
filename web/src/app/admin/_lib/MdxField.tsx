"use client";

import { Eye, Pencil } from "lucide-react";
import { type ReactNode, useState, useTransition } from "react";

import { loadSession } from "./client";
import { previewMdx } from "./preview";

/** A large MDX textarea with a server-rendered preview (same renderer as the public site). */
export function MdxField({
  label,
  value,
  onChange,
  rows = 24,
  help,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  help?: ReactNode;
}) {
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [preview, setPreview] = useState<ReactNode>(null);
  const [pending, start] = useTransition();

  function showPreview() {
    setMode("preview");
    start(async () => {
      setPreview(await previewMdx(loadSession()?.token ?? "", value));
    });
  }

  return (
    <div className="admin-field wide">
      <div className="flex items-center justify-between">
        <span className="admin-label">{label}</span>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" className="tab" aria-selected={mode === "edit"} onClick={() => setMode("edit")}>
            <Pencil size={13} className="mr-1 inline" aria-hidden /> Write
          </button>
          <button type="button" role="tab" className="tab" aria-selected={mode === "preview"} onClick={showPreview}>
            <Eye size={13} className="mr-1 inline" aria-hidden /> Preview
          </button>
        </div>
      </div>
      {mode === "edit" ? (
        <textarea
          className="textarea"
          rows={rows}
          value={value}
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Tab inserts two spaces instead of leaving the field.
            if (e.key === "Tab" && !e.shiftKey) {
              e.preventDefault();
              const el = e.currentTarget;
              const { selectionStart: s, selectionEnd: end } = el;
              onChange(value.slice(0, s) + "  " + value.slice(end));
              requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
            }
          }}
        />
      ) : (
        <div className="admin-preview prose-ds">{pending ? <p className="text-muted">Rendering…</p> : preview}</div>
      )}
      {help ? <span className="admin-hint">{help}</span> : null}
    </div>
  );
}

export const MDX_HELP = (
  <>
    Markdown + GFM tables. ```mermaid blocks become diagrams. Components: <code>{"<Callout type=\"tip|info|warn\">"}</code>,{" "}
    <code>{"<Sheet>"}</code>, <code>{"<Card title=\"…\" color=\"saffron|indigo|sky|green|amber|rose|violet|slate\">"}</code>. No
    imports or {"{expressions}"}.
  </>
);
