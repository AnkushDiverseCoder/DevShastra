"use client";

import { X } from "lucide-react";

import { dismissNotice, useLearn } from "@/lib/learn/store";

/** One-line message from the learner store (merge done, offline, account deleted). */
export function NoticeBar() {
  const s = useLearn();
  if (!s?.notice) return null;
  return (
    <div className="notice-bar" role="status">
      <span>{s.notice}</span>
      <button type="button" className="icon-btn" onClick={dismissNotice} aria-label="Dismiss">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
