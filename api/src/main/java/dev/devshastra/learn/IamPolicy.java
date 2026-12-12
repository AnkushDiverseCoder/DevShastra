package dev.devshastra.learn;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import tools.jackson.databind.JsonNode;

/**
 * Decides whether an AWS request is allowed, following the documented evaluation logic for a request within
 * one account made by an IAM user (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html):
 * <ol>
 * <li>an explicit {@code Deny} in any policy wins;</li>
 * <li>with SCPs, some SCP must allow the request;</li>
 * <li>a resource-based policy that allows the user's own ARN allows the request, whatever the identity
 * policies and permissions boundary say;</li>
 * <li>otherwise an identity-based policy must allow it, and a permissions boundary (if any) must allow it too.</li>
 * </ol>
 * Supported: Action/NotAction, Resource/NotResource (wildcards per ARN segment), Principal (AWS ARNs and
 * account ids, or "*" in a Deny), and the String, Numeric and Bool condition operators. Session policies,
 * RCPs, roles and cross-account requests are not modelled; such scenarios are rejected, never guessed.
 * Mirrored by web/src/lib/learn/iam.ts; both pass shared/iam-vectors.json.
 */
public final class IamPolicy {

    public record Result(String decision, String reason, String by) {
    }

    public static final class Invalid extends RuntimeException {
        public Invalid(String message) {
            super(message);
        }
    }

    static final Pattern USER_ARN = Pattern.compile("^arn:aws:iam::(\\d{12}):user/[\\w+=,.@/-]+$");
    static final Pattern ACTION = Pattern.compile("^[a-z0-9-]+:[A-Za-z0-9*?]+$");
    static final Set<String> STATEMENT_KEYS = Set.of("Sid", "Effect", "Action", "NotAction", "Resource", "NotResource",
            "Principal", "Condition");
    static final Set<String> OPERATORS = Set.of("StringEquals", "StringNotEquals", "StringEqualsIgnoreCase",
            "StringNotEqualsIgnoreCase", "StringLike", "StringNotLike", "NumericEquals", "NumericNotEquals",
            "NumericLessThan", "NumericLessThanEquals", "NumericGreaterThan", "NumericGreaterThanEquals", "Bool");

    private IamPolicy() {
    }

    private record Request(String principal, String account, String action, String resource, Map<String, String> context) {
    }

    private record Statement(String label, boolean allow, JsonNode node) {
    }

    private enum PrincipalMatch { NONE, DIRECT, ACCOUNT, ANY }

    /** @throws Invalid when the scenario is malformed or uses something this evaluator does not model */
    public static Result evaluate(JsonNode s) {
        if (s == null || !s.isObject()) {
            throw new Invalid("the scenario must be an object");
        }
        for (String k : s.propertyNames()) {
            if (!Set.of("request", "identityPolicies", "permissionsBoundary", "scps", "resourcePolicy").contains(k)) {
                throw new Invalid("unknown scenario key " + k);
            }
        }
        Request req = request(s.path("request"));
        if (!s.path("identityPolicies").isArray()) {
            throw new Invalid("identityPolicies must be a list (it may be empty)");
        }
        List<Statement> identity = new ArrayList<>();
        int i = 0;
        for (JsonNode p : s.get("identityPolicies")) {
            identity.addAll(statements(p, "identity policy " + (++i), false));
        }
        List<Statement> boundary = present(s, "permissionsBoundary") ? statements(s.get("permissionsBoundary"), "permissions boundary", false) : null;
        List<Statement> resource = present(s, "resourcePolicy") ? statements(s.get("resourcePolicy"), "resource policy", true) : null;
        List<Statement> scps = null;
        if (present(s, "scps")) {
            if (!s.get("scps").isArray()) {
                throw new Invalid("scps must be a list");
            }
            scps = new ArrayList<>();
            int j = 0;
            for (JsonNode p : s.get("scps")) {
                scps.addAll(statements(p, "SCP " + (++j), false));
            }
        }

        // 1. An explicit deny in any policy wins.
        List<List<Statement>> all = new ArrayList<>();
        if (scps != null) {
            all.add(scps);
        }
        if (resource != null) {
            all.add(resource);
        }
        all.add(identity);
        if (boundary != null) {
            all.add(boundary);
        }
        for (List<Statement> group : all) {
            for (Statement st : group) {
                if (!st.allow() && applies(st, req) && principal(st, req) != PrincipalMatch.NONE) {
                    return new Result("Deny", "explicit-deny", st.label());
                }
            }
        }
        // 2. With SCPs, one must allow the request.
        if (scps != null && firstAllow(scps, req) == null) {
            return new Result("Deny", "no-scp-allow", null);
        }
        // 3. A resource-based policy that names the user allows it on its own.
        if (resource != null) {
            for (Statement st : resource) {
                if (st.allow() && applies(st, req) && principal(st, req) == PrincipalMatch.DIRECT) {
                    return new Result("Allow", "resource-policy-allow", st.label());
                }
            }
        }
        // 4. Otherwise an identity-based policy must allow it, and the boundary too.
        Statement grant = firstAllow(identity, req);
        if (grant == null) {
            return new Result("Deny", "no-identity-allow", null);
        }
        if (boundary != null && firstAllow(boundary, req) == null) {
            return new Result("Deny", "boundary-no-allow", null);
        }
        return new Result("Allow", "allowed", grant.label());
    }

    private static boolean present(JsonNode s, String key) {
        return s.has(key) && !s.get(key).isNull();
    }

    private static Statement firstAllow(List<Statement> list, Request req) {
        for (Statement st : list) {
            if (st.allow() && applies(st, req)) {
                return st;
            }
        }
        return null;
    }

    private static Request request(JsonNode r) {
        if (!r.isObject()) {
            throw new Invalid("request is required");
        }
        String principal = r.path("principal").asString("");
        var m = USER_ARN.matcher(principal);
        if (!m.matches()) {
            throw new Invalid("request.principal must be an IAM user ARN");
        }
        String action = r.path("action").asString("");
        if (!action.matches("^[a-z0-9-]+:[A-Za-z0-9]+$")) {
            throw new Invalid("request.action must look like service:ActionName");
        }
        String resource = r.path("resource").asString("");
        if (resource.isEmpty()) {
            throw new Invalid("request.resource is required");
        }
        Map<String, String> context = new HashMap<>();
        if (r.has("context")) {
            if (!r.get("context").isObject()) {
                throw new Invalid("request.context must be an object");
            }
            for (var e : r.get("context").properties()) {
                JsonNode v = e.getValue();
                if (!v.isValueNode() || v.isNull()) {
                    throw new Invalid("context values must be strings, numbers or booleans");
                }
                context.put(e.getKey().toLowerCase(Locale.ROOT), v.asString());
            }
        }
        return new Request(principal, m.group(1), action, resource, context);
    }

    private static List<Statement> statements(JsonNode policy, String name, boolean resourceBased) {
        if (!policy.isObject() || !policy.has("Statement")) {
            throw new Invalid(name + " needs a Statement");
        }
        if (policy.has("Version") && !"2012-10-17".equals(policy.get("Version").asString(""))) {
            throw new Invalid(name + ": Version must be 2012-10-17");
        }
        JsonNode raw = policy.get("Statement");
        List<JsonNode> nodes = new ArrayList<>();
        if (raw.isArray()) {
            raw.forEach(nodes::add);
        } else {
            nodes.add(raw);
        }
        List<Statement> out = new ArrayList<>();
        int n = 0;
        for (JsonNode st : nodes) {
            n++;
            String label = name + " › " + (st.hasNonNull("Sid") ? st.get("Sid").asString() : "statement " + n);
            if (!st.isObject()) {
                throw new Invalid(label + ": a statement must be an object");
            }
            for (String k : st.propertyNames()) {
                if (!STATEMENT_KEYS.contains(k)) {
                    throw new Invalid(label + ": " + k + " is not supported");
                }
            }
            String effect = st.path("Effect").asString("");
            if (!effect.equals("Allow") && !effect.equals("Deny")) {
                throw new Invalid(label + ": Effect must be Allow or Deny");
            }
            if (st.has("Action") == st.has("NotAction")) {
                throw new Invalid(label + ": use exactly one of Action and NotAction");
            }
            if (st.has("Resource") == st.has("NotResource")) {
                throw new Invalid(label + ": use exactly one of Resource and NotResource");
            }
            for (String a : strings(st.has("Action") ? st.get("Action") : st.get("NotAction"), label)) {
                if (!a.equals("*") && !ACTION.matcher(a).matches()) {
                    throw new Invalid(label + ": bad action " + a);
                }
            }
            strings(st.has("Resource") ? st.get("Resource") : st.get("NotResource"), label);
            if (resourceBased) {
                if (!st.has("Principal")) {
                    throw new Invalid(label + ": a resource policy statement needs a Principal");
                }
                if (effect.equals("Allow") && principals(st.get("Principal"), label).contains("*")) {
                    throw new Invalid(label + ": Principal \"*\" in an Allow is not modelled");
                }
            } else if (st.has("Principal")) {
                throw new Invalid(label + ": only a resource policy has a Principal");
            }
            if (st.has("Condition")) {
                checkCondition(st.get("Condition"), label);
            }
            out.add(new Statement(label, effect.equals("Allow"), st));
        }
        return out;
    }

    private static List<String> strings(JsonNode v, String label) {
        List<String> out = new ArrayList<>();
        if (v.isString()) {
            out.add(v.asString());
        } else if (v.isArray() && !v.isEmpty()) {
            for (JsonNode x : v) {
                if (!x.isString()) {
                    throw new Invalid(label + ": expected strings");
                }
                out.add(x.asString());
            }
        } else {
            throw new Invalid(label + ": expected a string or a list of strings");
        }
        return out;
    }

    private static List<String> principals(JsonNode p, String label) {
        if (p.isString()) {
            if (!p.asString().equals("*")) {
                throw new Invalid(label + ": Principal must be \"*\" or {\"AWS\": ...}");
            }
            return List.of("*");
        }
        if (!p.isObject() || p.size() != 1 || !p.has("AWS")) {
            throw new Invalid(label + ": only AWS principals are modelled");
        }
        return strings(p.get("AWS"), label);
    }

    private static void checkCondition(JsonNode c, String label) {
        if (!c.isObject()) {
            throw new Invalid(label + ": Condition must be an object");
        }
        for (var op : c.properties()) {
            if (!OPERATORS.contains(op.getKey())) {
                throw new Invalid(label + ": condition operator " + op.getKey() + " is not modelled");
            }
            if (!op.getValue().isObject() || op.getValue().isEmpty()) {
                throw new Invalid(label + ": " + op.getKey() + " needs keys");
            }
            for (var k : op.getValue().properties()) {
                JsonNode v = k.getValue();
                if (!(v.isValueNode() && !v.isNull()) && !(v.isArray() && !v.isEmpty())) {
                    throw new Invalid(label + ": " + k.getKey() + " needs a value or a list of values");
                }
            }
        }
    }

    private static boolean applies(Statement st, Request req) {
        JsonNode s = st.node();
        boolean action = s.has("Action")
                ? anyMatch(s.get("Action"), a -> actionMatches(a, req.action()))
                : !anyMatch(s.get("NotAction"), a -> actionMatches(a, req.action()));
        if (!action) {
            return false;
        }
        boolean resource = s.has("Resource")
                ? anyMatch(s.get("Resource"), r -> arnMatches(r, req.resource()))
                : !anyMatch(s.get("NotResource"), r -> arnMatches(r, req.resource()));
        return resource && (!s.has("Condition") || conditionHolds(s.get("Condition"), req.context()));
    }

    private static PrincipalMatch principal(Statement st, Request req) {
        if (!st.node().has("Principal")) {
            return PrincipalMatch.ANY; // identity policies, boundaries and SCPs apply to the caller
        }
        PrincipalMatch best = PrincipalMatch.NONE;
        for (String p : principals(st.node().get("Principal"), st.label())) {
            if (p.equals(req.principal())) {
                return PrincipalMatch.DIRECT;
            }
            if (p.equals("*")) {
                best = PrincipalMatch.ANY;
            } else if ((p.equals(req.account()) || p.equals("arn:aws:iam::" + req.account() + ":root")) && best == PrincipalMatch.NONE) {
                best = PrincipalMatch.ACCOUNT;
            }
        }
        return best;
    }

    private interface Test {
        boolean on(String value);
    }

    private static boolean anyMatch(JsonNode v, Test t) {
        if (v.isString()) {
            return t.on(v.asString());
        }
        for (JsonNode x : v) {
            if (t.on(x.asString())) {
                return true;
            }
        }
        return false;
    }

    /** Actions are case-insensitive; * matches any run of characters and ? one character. */
    static boolean actionMatches(String pattern, String action) {
        return glob(pattern.toLowerCase(Locale.ROOT), true).matcher(action.toLowerCase(Locale.ROOT)).matches();
    }

    /**
     * Resource ARNs are case-sensitive. A wildcard stays within its colon-separated segment, except that a *
     * at the end of a segment can match beyond the colons.
     */
    static boolean arnMatches(String pattern, String arn) {
        return pattern.equals("*") || glob(pattern, false).matcher(arn).matches();
    }

    static Pattern glob(String pattern, boolean free) {
        StringBuilder re = new StringBuilder();
        for (int i = 0; i < pattern.length(); i++) {
            char c = pattern.charAt(i);
            boolean segmentEnd = i + 1 == pattern.length() || pattern.charAt(i + 1) == ':';
            if (c == '*') {
                re.append(free || segmentEnd ? ".*" : "[^:]*");
            } else if (c == '?') {
                re.append(free ? "." : "[^:]");
            } else {
                re.append(Pattern.quote(String.valueOf(c)));
            }
        }
        return Pattern.compile(re.toString(), Pattern.DOTALL);
    }

    /** Operators AND, keys AND, values OR (NOR for negated operators). A missing key fails, or passes if negated. */
    static boolean conditionHolds(JsonNode condition, Map<String, String> context) {
        for (var op : condition.properties()) {
            String name = op.getKey();
            boolean negated = name.contains("Not");
            for (var k : op.getValue().properties()) {
                String actual = context.get(k.getKey().toLowerCase(Locale.ROOT));
                List<String> values = new ArrayList<>();
                if (k.getValue().isArray()) {
                    k.getValue().forEach(x -> values.add(x.asString()));
                } else {
                    values.add(k.getValue().asString());
                }
                boolean holds;
                if (actual == null) {
                    holds = negated;
                } else {
                    boolean any = false;
                    for (String v : values) {
                        any |= compare(name.replace("Not", ""), actual, v);
                    }
                    holds = negated != any;
                }
                if (!holds) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean compare(String op, String actual, String expected) {
        switch (op) {
            case "StringEquals":
                return actual.equals(expected);
            case "StringEqualsIgnoreCase":
                return actual.equalsIgnoreCase(expected);
            case "StringLike":
                return glob(expected, true).matcher(actual).matches();
            case "Bool":
                return actual.equalsIgnoreCase(expected);
            default:
                double a;
                double e;
                try {
                    a = Double.parseDouble(actual);
                    e = Double.parseDouble(expected);
                } catch (NumberFormatException ex) {
                    return false;
                }
                return switch (op) {
                    case "NumericEquals" -> a == e;
                    case "NumericLessThan" -> a < e;
                    case "NumericLessThanEquals" -> a <= e;
                    case "NumericGreaterThan" -> a > e;
                    case "NumericGreaterThanEquals" -> a >= e;
                    default -> throw new Invalid("unknown operator " + op);
                };
        }
    }
}
