"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Renders a Mermaid diagram in the browser. The Mermaid library is loaded only on pages that
 * have a diagram, and only when the diagram scrolls near the screen.
 */
export function Mermaid({ chart }: { chart: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = "mmd-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !chart.trim()) return;
    let cancelled = false;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const isDark = () => {
      const chosen = document.documentElement.dataset.theme;
      return chosen ? chosen === "dark" : media.matches;
    };

    async function draw() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark() ? "dark" : "neutral",
          fontFamily: "inherit",
        });
        const { svg } = await mermaid.render(`${id}-${isDark() ? "d" : "l"}`, chart);
        if (!cancelled && el) el.innerHTML = svg;
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Diagram error");
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          draw();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    // Redraw on a theme change, but only diagrams that were already drawn.
    const onTheme = () => {
      if (el.querySelector("svg")) draw();
    };
    media.addEventListener("change", onTheme);
    window.addEventListener("devshastra:theme", onTheme);
    return () => {
      cancelled = true;
      observer.disconnect();
      media.removeEventListener("change", onTheme);
      window.removeEventListener("devshastra:theme", onTheme);
    };
  }, [chart, id]);

  if (error) {
    return (
      <div className="callout callout-warn" role="alert">
        Diagram could not be drawn: {error}
        <pre className="mt-2 text-xs whitespace-pre-wrap">{chart}</pre>
      </div>
    );
  }
  return (
    <figure className="mermaid-figure">
      <div ref={ref} className="mermaid-diagram" aria-label="Diagram">
        <pre className="mermaid-source">{chart}</pre>
      </div>
    </figure>
  );
}
