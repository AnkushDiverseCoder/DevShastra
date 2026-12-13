"use client";

import { useEffect, useState } from "react";

import { savedPaths } from "@/lib/pwa/sw-client";

const label = (path: string) =>
  path === "/"
    ? "Dashboard"
    : path
        .split("/")
        .filter(Boolean)
        .map((s) => s.replace(/^\d+-/, "").replace(/-/g, " "))
        .join(" › ");

/** Lists the pages this device has saved, so a learner offline can still reach them. */
export function SavedPages() {
  const [paths, setPaths] = useState<string[] | null>(null);
  useEffect(() => {
    savedPaths().then((p) => setPaths(p.sort()));
  }, []);
  if (paths === null) return <p className="text-muted">Looking for saved pages…</p>;
  if (paths.length === 0) {
    return (
      <p className="text-muted">
        Nothing is saved yet. Pages you open are kept automatically, and each level has a &quot;Save this level for
        offline&quot; button.
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {paths.map((p) => (
        <li key={p}>
          <a href={p} className="underline">
            {label(p)}
          </a>
        </li>
      ))}
    </ul>
  );
}
