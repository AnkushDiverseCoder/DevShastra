import type { Metadata } from "next";

import { SavedPages } from "@/components/SavedPages";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

/** Served by the service worker when a page is not saved and the network is down. */
export default function OfflinePage() {
  return (
    <>
      <PageHeader title="You're offline" lead="This page isn't saved on this device. These pages are." />
      <div className="container-ds page-body">
        <SavedPages />
      </div>
    </>
  );
}
