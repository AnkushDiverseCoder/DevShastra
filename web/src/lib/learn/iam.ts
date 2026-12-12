/**
 * AWS IAM policy evaluation for one IAM user in one account, mirrored from IamPolicy.java (both pass
 * shared/iam-vectors.json). Source: https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html
 * Order: an explicit Deny anywhere wins; with SCPs one must allow; a resource policy that allows the user's own
 * ARN allows on its own; otherwise an identity policy must allow, and the permissions boundary too.
 */
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

export type IamResult = { decision: "Allow" | "Deny"; reason: string; by: string | null };
export class IamInvalid extends Error {}

export const REASONS: Record<string, string> = {
  "explicit-deny": "An explicit Deny applies, and an explicit Deny always wins.",
  "no-scp-allow": "No SCP allows the action, so it is denied before identity policies are read.",
  "resource-policy-allow": "The resource policy allows this user by ARN, so identity policies and the boundary are not needed.",
  "no-identity-allow": "No identity-based policy allows it: an implicit deny.",
  "boundary-no-allow": "An identity policy allows it, but the permissions boundary does not: an implicit deny.",
  allowed: "An identity policy allows it, nothing denies it, and every limit (SCP, boundary) allows it too.",
};

const USER_ARN = /^arn:aws:iam::(\d{12}):user\/[\w+=,.@/-]+$/;
const ACTION = /^[a-z0-9-]+:[A-Za-z0-9*?]+$/;
const STATEMENT_KEYS = new Set(["Sid", "Effect", "Action", "NotAction", "Resource", "NotResource", "Principal", "Condition"]);
const OPERATORS = new Set([
  "StringEquals", "StringNotEquals", "StringEqualsIgnoreCase", "StringNotEqualsIgnoreCase", "StringLike", "StringNotLike",
  "NumericEquals", "NumericNotEquals", "NumericLessThan", "NumericLessThanEquals", "NumericGreaterThan", "NumericGreaterThanEquals", "Bool",
]);
const SCENARIO_KEYS = new Set(["request", "identityPolicies", "permissionsBoundary", "scps", "resourcePolicy"]);

type Request = { principal: string; account: string; action: string; resource: string; context: Map<string, string> };
type Statement = { label: string; allow: boolean; node: Obj };

const isObj = (x: Json | undefined): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const present = (s: Obj, k: string) => k in s && s[k] !== null;
/** Java's asString for value nodes: numbers without a trailing ".0" for whole values. */
const text = (v: Json): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : typeof v === "boolean" ? String(v) : "");

export function evaluate(s: Json): IamResult {
  if (!isObj(s)) throw new IamInvalid("the scenario must be an object");
  for (const k of Object.keys(s)) if (!SCENARIO_KEYS.has(k)) throw new IamInvalid(`unknown scenario key ${k}`);
  const req = request(s.request);
  if (!Array.isArray(s.identityPolicies)) throw new IamInvalid("identityPolicies must be a list (it may be empty)");
  const identity = s.identityPolicies.flatMap((p, i) => statements(p, `identity policy ${i + 1}`, false));
  const boundary = present(s, "permissionsBoundary") ? statements(s.permissionsBoundary, "permissions boundary", false) : null;
  const resource = present(s, "resourcePolicy") ? statements(s.resourcePolicy, "resource policy", true) : null;
  let scps: Statement[] | null = null;
  if (present(s, "scps")) {
    if (!Array.isArray(s.scps)) throw new IamInvalid("scps must be a list");
    scps = s.scps.flatMap((p, i) => statements(p, `SCP ${i + 1}`, false));
  }

  for (const group of [scps, resource, identity, boundary]) {
    for (const st of group ?? []) if (!st.allow && applies(st, req) && principal(st, req) !== "none") return { decision: "Deny", reason: "explicit-deny", by: st.label };
  }
  if (scps && !firstAllow(scps, req)) return { decision: "Deny", reason: "no-scp-allow", by: null };
  for (const st of resource ?? []) if (st.allow && applies(st, req) && principal(st, req) === "direct") return { decision: "Allow", reason: "resource-policy-allow", by: st.label };
  const grant = firstAllow(identity, req);
  if (!grant) return { decision: "Deny", reason: "no-identity-allow", by: null };
  if (boundary && !firstAllow(boundary, req)) return { decision: "Deny", reason: "boundary-no-allow", by: null };
  return { decision: "Allow", reason: "allowed", by: grant.label };
}

const firstAllow = (list: Statement[], req: Request) => list.find((st) => st.allow && applies(st, req)) ?? null;

function request(r: Json | undefined): Request {
  if (!isObj(r)) throw new IamInvalid("request is required");
  const principal = typeof r.principal === "string" ? r.principal : "";
  const m = USER_ARN.exec(principal);
  if (!m) throw new IamInvalid("request.principal must be an IAM user ARN");
  const action = typeof r.action === "string" ? r.action : "";
  if (!/^[a-z0-9-]+:[A-Za-z0-9]+$/.test(action)) throw new IamInvalid("request.action must look like service:ActionName");
  const resource = typeof r.resource === "string" ? r.resource : "";
  if (!resource) throw new IamInvalid("request.resource is required");
  const context = new Map<string, string>();
  if ("context" in r) {
    if (!isObj(r.context)) throw new IamInvalid("request.context must be an object");
    for (const [k, v] of Object.entries(r.context)) {
      if (v === null || typeof v === "object") throw new IamInvalid("context values must be strings, numbers or booleans");
      context.set(k.toLowerCase(), text(v));
    }
  }
  return { principal, account: m[1], action, resource, context };
}

function strings(v: Json | undefined, label: string): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v) && v.length > 0) {
    return v.map((x) => {
      if (typeof x !== "string") throw new IamInvalid(`${label}: expected strings`);
      return x;
    });
  }
  throw new IamInvalid(`${label}: expected a string or a list of strings`);
}

function principals(p: Json | undefined, label: string): string[] {
  if (typeof p === "string") {
    if (p !== "*") throw new IamInvalid(`${label}: Principal must be "*" or {"AWS": ...}`);
    return ["*"];
  }
  if (!isObj(p) || Object.keys(p).length !== 1 || !("AWS" in p)) throw new IamInvalid(`${label}: only AWS principals are modelled`);
  return strings(p.AWS, label);
}

function statements(policy: Json | undefined, name: string, resourceBased: boolean): Statement[] {
  if (!isObj(policy) || !("Statement" in policy)) throw new IamInvalid(`${name} needs a Statement`);
  if ("Version" in policy && policy.Version !== "2012-10-17") throw new IamInvalid(`${name}: Version must be 2012-10-17`);
  const raw = policy.Statement;
  const nodes = Array.isArray(raw) ? raw : [raw];
  return nodes.map((st, i) => {
    const label = `${name} › ${isObj(st) && st.Sid != null ? text(st.Sid) : `statement ${i + 1}`}`;
    if (!isObj(st)) throw new IamInvalid(`${label}: a statement must be an object`);
    for (const k of Object.keys(st)) if (!STATEMENT_KEYS.has(k)) throw new IamInvalid(`${label}: ${k} is not supported`);
    if (st.Effect !== "Allow" && st.Effect !== "Deny") throw new IamInvalid(`${label}: Effect must be Allow or Deny`);
    if ("Action" in st === "NotAction" in st) throw new IamInvalid(`${label}: use exactly one of Action and NotAction`);
    if ("Resource" in st === "NotResource" in st) throw new IamInvalid(`${label}: use exactly one of Resource and NotResource`);
    for (const a of strings("Action" in st ? st.Action : st.NotAction, label)) if (a !== "*" && !ACTION.test(a)) throw new IamInvalid(`${label}: bad action ${a}`);
    strings("Resource" in st ? st.Resource : st.NotResource, label);
    if (resourceBased) {
      if (!("Principal" in st)) throw new IamInvalid(`${label}: a resource policy statement needs a Principal`);
      if (st.Effect === "Allow" && principals(st.Principal, label).includes("*")) throw new IamInvalid(`${label}: Principal "*" in an Allow is not modelled`);
    } else if ("Principal" in st) throw new IamInvalid(`${label}: only a resource policy has a Principal`);
    if ("Condition" in st) checkCondition(st.Condition, label);
    return { label, allow: st.Effect === "Allow", node: st };
  });
}

function checkCondition(c: Json | undefined, label: string) {
  if (!isObj(c)) throw new IamInvalid(`${label}: Condition must be an object`);
  for (const [op, keys] of Object.entries(c)) {
    if (!OPERATORS.has(op)) throw new IamInvalid(`${label}: condition operator ${op} is not modelled`);
    if (!isObj(keys) || Object.keys(keys).length === 0) throw new IamInvalid(`${label}: ${op} needs keys`);
    for (const [k, v] of Object.entries(keys)) {
      const ok = (v !== null && typeof v !== "object") || (Array.isArray(v) && v.length > 0);
      if (!ok) throw new IamInvalid(`${label}: ${k} needs a value or a list of values`);
    }
  }
}

function applies(st: Statement, req: Request): boolean {
  const s = st.node;
  const anyOf = (v: Json, t: (x: string) => boolean) => (typeof v === "string" ? t(v) : (v as Json[]).some((x) => t(text(x))));
  const action = "Action" in s ? anyOf(s.Action, (a) => actionMatches(a, req.action)) : !anyOf(s.NotAction, (a) => actionMatches(a, req.action));
  if (!action) return false;
  const resource = "Resource" in s ? anyOf(s.Resource, (r) => arnMatches(r, req.resource)) : !anyOf(s.NotResource, (r) => arnMatches(r, req.resource));
  return resource && (!("Condition" in s) || conditionHolds(s.Condition as Obj, req.context));
}

function principal(st: Statement, req: Request): "none" | "direct" | "account" | "any" {
  if (!("Principal" in st.node)) return "any";
  let best: "none" | "account" | "any" = "none";
  for (const p of principals(st.node.Principal, st.label)) {
    if (p === req.principal) return "direct";
    if (p === "*") best = "any";
    else if ((p === req.account || p === `arn:aws:iam::${req.account}:root`) && best === "none") best = "account";
  }
  return best;
}

function glob(pattern: string, free: boolean): RegExp {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    const segmentEnd = i + 1 === pattern.length || pattern[i + 1] === ":";
    if (c === "*") re += free || segmentEnd ? "[\\s\\S]*" : "[^:]*";
    else if (c === "?") re += free ? "[\\s\\S]" : "[^:]";
    else re += c.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

export const actionMatches = (pattern: string, action: string) => glob(pattern.toLowerCase(), true).test(action.toLowerCase());
export const arnMatches = (pattern: string, arn: string) => pattern === "*" || glob(pattern, false).test(arn);

function conditionHolds(condition: Obj, context: Map<string, string>): boolean {
  for (const [op, keys] of Object.entries(condition)) {
    const negated = op.includes("Not");
    const base = op.replace("Not", "");
    for (const [k, v] of Object.entries(keys as Obj)) {
      const actual = context.get(k.toLowerCase());
      const values = (Array.isArray(v) ? v : [v]).map(text);
      const holds = actual === undefined ? negated : negated !== values.some((e) => compare(base, actual, e));
      if (!holds) return false;
    }
  }
  return true;
}

function compare(op: string, actual: string, expected: string): boolean {
  switch (op) {
    case "StringEquals":
      return actual === expected;
    case "StringEqualsIgnoreCase":
      return actual.toLowerCase() === expected.toLowerCase();
    case "StringLike":
      return glob(expected, true).test(actual);
    case "Bool":
      return actual.toLowerCase() === expected.toLowerCase();
  }
  const a = Number(actual);
  const e = Number(expected);
  if (actual.trim() === "" || expected.trim() === "" || Number.isNaN(a) || Number.isNaN(e)) return false;
  switch (op) {
    case "NumericEquals":
      return a === e;
    case "NumericLessThan":
      return a < e;
    case "NumericLessThanEquals":
      return a <= e;
    case "NumericGreaterThan":
      return a > e;
    case "NumericGreaterThanEquals":
      return a >= e;
  }
  throw new IamInvalid(`unknown operator ${op}`);
}
