import type { Metadata } from "next";
import { Suspense } from "react";

import { SignInPanel } from "@/components/learn/SignInPanel";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage() {
  return (
    <>
      <PageHeader title="Sign in" />
      <div className="container-ds page-body">
        <Suspense fallback={<div className="signin-card practice-card">Loading…</div>}>
          <SignInPanel />
        </Suspense>
      </div>
    </>
  );
}
