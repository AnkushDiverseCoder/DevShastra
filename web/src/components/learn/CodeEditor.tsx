"use client";

import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { PostgreSQL, sql } from "@codemirror/lang-sql";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup, EditorView } from "codemirror";
import { useEffect, useRef } from "react";

import type { Lang } from "@/lib/learn/run/protocol";

/**
 * CodeMirror 6 editor. Tab indents; Esc then Tab moves focus out (CodeMirror's built-in escape hatch).
 * Ctrl/Cmd+Enter calls onRun. The document is replaced with load() whenever docId changes.
 */

const theme = EditorView.theme(
  {
    "&": {
      backgroundColor: "var(--code-bg)",
      color: "var(--code-text)",
      border: "1px solid var(--code-border)",
      borderRadius: "var(--r-lg)",
      fontSize: "0.88rem",
    },
    "&.cm-focused": { outline: "2px solid var(--primary)", outlineOffset: "2px" },
    ".cm-scroller": { fontFamily: "var(--font-mono), ui-monospace, monospace", minHeight: "20rem", maxHeight: "65vh" },
    ".cm-content": { caretColor: "var(--code-text)", padding: "0.75rem 0" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--code-text)" },
    ".cm-gutters": { backgroundColor: "var(--code-bg)", color: "var(--code-comment)", border: "none", borderRadius: "var(--r-lg)" },
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "var(--code-active-line)" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "var(--code-selection)",
    },
    ".cm-tooltip": { backgroundColor: "var(--bg-elev)", color: "var(--fg)", border: "1px solid var(--border-strong)" },
  },
  { dark: true },
);

const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword, t.definitionKeyword], color: "var(--code-keyword)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--code-string)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--code-number)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: "var(--code-function)" },
  { tag: [t.typeName, t.className], color: "var(--code-type)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--code-comment)", fontStyle: "italic" },
]);

function language(lang: Lang) {
  if (lang === "python") return [python(), indentUnit.of("    ")];
  if (lang === "sql") return [sql({ dialect: PostgreSQL }), indentUnit.of("  ")];
  return [javascript({ typescript: lang === "typescript" }), indentUnit.of("  ")];
}

export function CodeEditor({
  lang,
  docId,
  load,
  onChange,
  onRun,
  labelledBy,
  describedBy,
}: {
  lang: Lang;
  docId: string;
  load: () => string;
  onChange: (code: string) => void;
  onRun: () => void;
  labelledBy: string;
  describedBy?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langSlot = useRef(new Compartment());
  const callbacks = useRef({ load, onChange, onRun });
  useEffect(() => {
    callbacks.current = { load, onChange, onRun };
  });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: "",
        extensions: [
          basicSetup,
          keymap.of([
            { key: "Mod-Enter", run: () => (callbacks.current.onRun(), true) },
            indentWithTab,
          ]),
          langSlot.current.of([]),
          theme,
          syntaxHighlighting(highlight),
          EditorView.contentAttributes.of({
            // Already focusable (contenteditable); the explicit tab stop lets checkers see that the
            // scrolling editor can be reached by keyboard.
            tabindex: "0",
            "aria-labelledby": labelledBy,
            ...(describedBy ? { "aria-describedby": describedBy } : {}),
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) callbacks.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
  }, [labelledBy, describedBy]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const doc = callbacks.current.load();
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: doc },
      effects: langSlot.current.reconfigure(language(lang)),
    });
    callbacks.current.onChange(doc);
  }, [docId, lang]);

  return <div ref={host} className="code-editor" />;
}
