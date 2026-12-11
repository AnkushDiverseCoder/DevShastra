import type { Metadata } from "next";

import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy", description: "What DevShastra stores about learners, and how to delete it." };

export default function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privacy" />
      <div className="container-ds page-body">
        <div className="prose-ds max-w-3xl">
          <h2>Reading needs no account</h2>
          <p>
            Every lesson and question can be read without signing in. Reading progress and guest practice answers are kept in your
            browser&apos;s local storage and never leave your device unless you sign in.
          </p>
          <h2>What an account stores</h2>
          <ul>
            <li>The name you choose. It is shown only to you.</li>
            <li>
              How you sign in: the id Google gives this site (no email address: only the <code>openid profile</code> scopes are
              requested), or the public key of your passkey. No passwords are stored.
            </li>
            <li>Your learning data: lessons you marked, bookmarks, notes, practice answers with the time taken, and your mistake notebook.</li>
            <li>When the account was created and roughly when it was last used.</li>
          </ul>
          <h2>Cookies</h2>
          <p>
            One cookie, <code>ds_session</code>, keeps you signed in for up to 30 days. It is HttpOnly and is sent only to this site.
            During Google sign-in a second cookie, <code>ds_oauth</code>, holds the sign-in state for up to 10 minutes. There are no
            analytics or advertising cookies.
          </p>
          <h2>Your controls</h2>
          <ul>
            <li>Export everything as JSON or CSV from My learning.</li>
            <li>Delete your account from My learning. It removes the account and every row of learning data at once.</li>
          </ul>
        </div>
      </div>
    </>
  );
}
