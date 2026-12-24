import type { Metadata } from "next";

import { IamEvaluator } from "@/components/learn/IamEvaluator";
import { SourcesNote } from "@/components/SourcesNote";
import { Breadcrumbs, PageHeader } from "@/components/ui";

export const metadata: Metadata = {
  title: "IAM policy evaluator",
  description: "Check whether AWS IAM policies allow a request, and see which statement decides.",
};

export default function IamEvaluatorPage() {
  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: "Learn", href: "/learn" }, { label: "Cloud Training", href: "/learn/cloud" }, { label: "IAM policy evaluator" }]} />}
        title="IAM policy evaluator"
        lead="One IAM user, one account. Edit the policies and the request, then evaluate."
      />
      <div className="container-ds page-body max-w-4xl">
        <IamEvaluator />
        <section className="mt-8 text-sm text-muted" aria-label="What this models">
          <p>
            It follows the order in the AWS guide{" "}
            <a href="https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html" target="_blank" rel="noopener noreferrer">
              How AWS enforcement code logic evaluates requests
            </a>
            : an explicit Deny wins; then SCPs must allow; a resource policy that names the user allows on its own; otherwise an identity policy must allow, and the permissions
            boundary too.
          </p>
          <p className="mt-2">
            It runs in your browser. Not modelled: roles and sessions, session policies, RCPs, cross-account requests, IP and date conditions, and <code>Principal: &quot;*&quot;</code> in an
            Allow. Those are rejected rather than guessed. Every resource ARN is matched case-sensitively.
          </p>
        </section>
        <SourcesNote
          sources={[
            {
              title: "How AWS enforcement code logic evaluates requests",
              url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html",
            },
          ]}
        />
      </div>
    </>
  );
}
