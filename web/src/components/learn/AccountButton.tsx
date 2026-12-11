"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";

import { useLearn } from "@/lib/learn/store";

/** Header button: "Sign in", or the learner's initial linking to their dashboard. */
export function AccountButton() {
  const s = useLearn();
  if (s?.mode === "signed-in" && s.profile) {
    const initial = s.profile.displayName.trim().charAt(0).toUpperCase() || "?";
    return (
      <Link href="/me" className="account-btn" prefetch>
        <span className="avatar" aria-hidden>
          {initial}
        </span>
        <span className="max-sm:sr-only">My learning</span>
        {s.openMistakes > 0 ? (
          <span className="badge badge-hard" aria-label={`${s.openMistakes} open mistakes`}>
            {s.openMistakes}
          </span>
        ) : null}
      </Link>
    );
  }
  return (
    <Link href="/signin" className="account-btn signed-out" prefetch>
      <LogIn size={16} aria-hidden />
      <span className="max-sm:sr-only">Sign in</span>
    </Link>
  );
}
