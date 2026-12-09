import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminShell } from "./_lib/AdminShell";
import { PreviewClientRefs } from "./_lib/PreviewClientRefs";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <Suspense fallback={null}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
      <PreviewClientRefs />
    </>
  );
}
