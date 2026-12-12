"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { useId, useState } from "react";

import { evaluate, IamInvalid, REASONS, type IamResult } from "@/lib/learn/iam";

const USER = "arn:aws:iam::111122223333:user/asha";
const read = { Sid: "ReadReports", Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" };
const request = { principal: USER, action: "s3:GetObject", resource: "arn:aws:s3:::reports/2026/q1.csv", context: { "aws:SecureTransport": true } };

export const EXAMPLES: { label: string; scenario: unknown }[] = [
  { label: "An identity policy allows", scenario: { request, identityPolicies: [{ Version: "2012-10-17", Statement: [read] }] } },
  {
    label: "An explicit deny wins",
    scenario: {
      request,
      identityPolicies: [{ Version: "2012-10-17", Statement: [read, { Sid: "No2026", Effect: "Deny", Action: "s3:*", Resource: "arn:aws:s3:::reports/2026/*" }] }],
    },
  },
  {
    label: "A permissions boundary limits",
    scenario: {
      request,
      identityPolicies: [{ Version: "2012-10-17", Statement: [read] }],
      permissionsBoundary: { Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: "ec2:*", Resource: "*" }] },
    },
  },
  {
    label: "An SCP limits",
    scenario: {
      request,
      identityPolicies: [{ Version: "2012-10-17", Statement: [read] }],
      scps: [{ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["ec2:*", "cloudwatch:*"], Resource: "*" }] }],
    },
  },
  {
    label: "A bucket policy names the user",
    scenario: {
      request,
      identityPolicies: [],
      resourcePolicy: { Version: "2012-10-17", Statement: [{ Sid: "Asha", Effect: "Allow", Principal: { AWS: USER }, Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" }] },
    },
  },
  {
    label: "A condition on TLS",
    scenario: {
      request: { ...request, context: { "aws:SecureTransport": false } },
      identityPolicies: [{ Version: "2012-10-17", Statement: [read] }],
      resourcePolicy: {
        Version: "2012-10-17",
        Statement: [{ Sid: "TlsOnly", Effect: "Deny", Principal: "*", Action: "s3:*", Resource: "*", Condition: { Bool: { "aws:SecureTransport": "false" } } }],
      },
    },
  },
];

const pretty = (x: unknown) => JSON.stringify(x, null, 2);

type Outcome = { ok: true; result: IamResult } | { ok: false; message: string };

function run(text: string): Outcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, message: `Not valid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
  try {
    return { ok: true, result: evaluate(parsed as never) };
  } catch (e) {
    if (e instanceof IamInvalid) return { ok: false, message: e.message };
    throw e;
  }
}

/** Paste or edit a scenario and see the decision, why, and which statement decided it. */
export function IamEvaluator() {
  const id = useId();
  const [text, setText] = useState(() => pretty(EXAMPLES[0].scenario));
  const [outcome, setOutcome] = useState<Outcome>(() => run(pretty(EXAMPLES[0].scenario)));

  return (
    <div className="iam-tool">
      <div className="iam-examples" role="group" aria-label="Examples">
        {EXAMPLES.map((x) => (
          <button
            key={x.label}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const t = pretty(x.scenario);
              setText(t);
              setOutcome(run(t));
            }}
          >
            {x.label}
          </button>
        ))}
      </div>
      <form
        className="iam-form"
        onSubmit={(e) => {
          e.preventDefault();
          setOutcome(run(text));
        }}
      >
        <label className="field" htmlFor={`${id}-json`}>
          <span className="field-label">Scenario (JSON)</span>
        </label>
        <textarea
          id={`${id}-json`}
          className="textarea iam-json"
          value={text}
          spellCheck={false}
          aria-describedby={`${id}-help`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              setOutcome(run(text));
            }
          }}
        />
        <p id={`${id}-help`} className="text-sm text-muted">
          Keys: <code>request</code> (principal, action, resource, context), <code>identityPolicies</code>, and optionally <code>permissionsBoundary</code>, <code>scps</code> and{" "}
          <code>resourcePolicy</code>. Ctrl+Enter or ⌘+Enter evaluates.
        </p>
        <div className="practice-nav">
          <span />
          <button type="submit" className="btn btn-dark">
            Evaluate
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {outcome.ok ? (
          <div className={`feedback ${outcome.result.decision === "Allow" ? "right" : "wrong"}`}>
            <p className="feedback-title">
              {outcome.result.decision === "Allow" ? <CheckCircle2 size={18} aria-hidden /> : <XCircle size={18} aria-hidden />}
              {outcome.result.decision === "Allow" ? "Allowed" : "Denied"}
            </p>
            <p>{REASONS[outcome.result.reason]}</p>
            {outcome.result.by ? (
              <p className="text-sm">
                Decided by: <strong>{outcome.result.by}</strong>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="form-error" role="alert">
            {outcome.message}
          </p>
        )}
      </div>
    </div>
  );
}
