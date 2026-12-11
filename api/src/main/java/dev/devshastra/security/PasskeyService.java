package dev.devshastra.security;

import java.net.URI;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.web.webauthn.api.AuthenticatorAssertionResponse;
import org.springframework.security.web.webauthn.api.AuthenticatorSelectionCriteria;
import org.springframework.security.web.webauthn.api.Bytes;
import org.springframework.security.web.webauthn.api.CredentialRecord;
import org.springframework.security.web.webauthn.api.ImmutablePublicKeyCredentialUserEntity;
import org.springframework.security.web.webauthn.api.PublicKeyCredential;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialCreationOptions;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialRequestOptions;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialRpEntity;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialUserEntity;
import org.springframework.security.web.webauthn.api.ResidentKeyRequirement;
import org.springframework.security.web.webauthn.api.UserVerificationRequirement;
import org.springframework.security.web.webauthn.jackson.WebauthnJacksonModule;
import org.springframework.security.web.webauthn.management.ImmutablePublicKeyCredentialCreationOptionsRequest;
import org.springframework.security.web.webauthn.management.ImmutablePublicKeyCredentialRequestOptionsRequest;
import org.springframework.security.web.webauthn.management.ImmutableRelyingPartyRegistrationRequest;
import org.springframework.security.web.webauthn.management.PublicKeyCredentialUserEntityRepository;
import org.springframework.security.web.webauthn.management.RelyingPartyAuthenticationRequest;
import org.springframework.security.web.webauthn.management.RelyingPartyPublicKey;
import org.springframework.security.web.webauthn.management.UserCredentialRepository;
import org.springframework.security.web.webauthn.management.Webauthn4JRelyingPartyOperations;

import dev.devshastra.common.ApiExceptions;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Passkey (WebAuthn) registration and sign-in for the admin account and for learners, built on Spring
 * Security's relying-party operations (webauthn4j does the cryptographic checks).
 *
 * <p>Choices that make passkeys work on any device:
 * <ul>
 * <li>No authenticator attachment is requested, so the browser offers everything it has: Windows
 * Hello (PIN, face or fingerprint), Google Password Manager, iCloud Keychain, a phone via QR code,
 * or a security key.</li>
 * <li>Keys may be EdDSA, ES256 or RS256 (Windows Hello uses RS256).</li>
 * <li>Discoverable credentials (resident keys) are required, so sign-in needs no username.</li>
 * <li>User verification is required: the device must check a PIN, password, or biometric each time.
 * A Windows Hello PIN or a phone's screen lock is enough; no camera or fingerprint reader is needed.</li>
 * </ul>
 *
 * <p>The challenge of each ceremony is kept server-side for {@link #CEREMONY_TTL} and can be used once.
 * This store is in memory, which fits the single API instance this project runs.
 */
public class PasskeyService {

    private static final Logger log = LoggerFactory.getLogger(PasskeyService.class);

    static final Duration CEREMONY_TTL = Duration.ofMinutes(5);
    private static final int MAX_PENDING = 2_000;
    private static final int MAX_LABEL = 60;

    public record Started(String requestId, String optionsJson) {
    }

    public record PasskeyView(String id, String label, Instant created, Instant lastUsed, boolean synced,
            List<String> transports) {
    }

    private record Pending<T>(T options, Instant expires) {
    }

    private final Webauthn4JRelyingPartyOperations relyingParty;
    private final PublicKeyCredentialUserEntityRepository users;
    private final UserCredentialRepository credentials;
    private final JsonMapper json = JsonMapper.builder().addModule(new WebauthnJacksonModule()).build();
    private final JavaType assertionType = json.getTypeFactory()
            .constructParametricType(PublicKeyCredential.class, AuthenticatorAssertionResponse.class);
    private final Map<String, Pending<PublicKeyCredentialCreationOptions>> registrations = new ConcurrentHashMap<>();
    private final Map<String, Pending<PublicKeyCredentialRequestOptions>> logins = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final Clock clock;

    public PasskeyService(PublicKeyCredentialUserEntityRepository users, UserCredentialRepository credentials,
            String siteUrl, Clock clock) {
        this.users = users;
        this.credentials = credentials;
        this.clock = clock;
        URI site = URI.create(siteUrl);
        String origin = site.getScheme() + "://" + site.getHost() + (site.getPort() == -1 ? "" : ":" + site.getPort());
        PublicKeyCredentialRpEntity rp = PublicKeyCredentialRpEntity.builder()
                .id(site.getHost())
                .name("DevShastra")
                .build();
        this.relyingParty = new Webauthn4JRelyingPartyOperations(users, credentials, rp, Set.of(origin));
        this.relyingParty.setCustomizeCreationOptions(o -> o
                .authenticatorSelection(AuthenticatorSelectionCriteria.builder()
                        .residentKey(ResidentKeyRequirement.REQUIRED)
                        .userVerification(UserVerificationRequirement.REQUIRED)
                        .build())
                .timeout(CEREMONY_TTL));
        this.relyingParty.setCustomizeRequestOptions(o -> o
                .userVerification(UserVerificationRequirement.REQUIRED)
                .timeout(CEREMONY_TTL));
        log.info("Passkeys: relying party id '{}', allowed origin {}", site.getHost(), origin);
    }

    // ---- Registration (admin is already signed in) ----

    public Started startRegistration(Authentication admin) {
        PublicKeyCredentialCreationOptions options = relyingParty
                .createPublicKeyCredentialCreationOptions(new ImmutablePublicKeyCredentialCreationOptionsRequest(admin));
        String id = remember(registrations, options);
        return new Started(id, json.writeValueAsString(options));
    }

    /**
     * Starts registering the first passkey of a new learner. The WebAuthn user entity is created here
     * with a readable name, so the browser's passkey picker shows the learner's name, not an id.
     */
    public Started startNewUserRegistration(String username, String displayName) {
        if (users.findByUsername(username) != null) {
            throw new ApiExceptions.Conflict("This passkey account already exists.");
        }
        users.save(ImmutablePublicKeyCredentialUserEntity.builder()
                .name(username)
                .id(Bytes.random())
                .displayName(displayName)
                .build());
        Authentication who = new UsernamePasswordAuthenticationToken(username, null, List.of());
        PublicKeyCredentialCreationOptions options = relyingParty
                .createPublicKeyCredentialCreationOptions(new ImmutablePublicKeyCredentialCreationOptionsRequest(who));
        String id = remember(registrations, options);
        return new Started(id, json.writeValueAsString(options));
    }

    /** Removes a WebAuthn user entity and all its passkeys (learner account deletion, abandoned sign-ups). */
    public void deleteUser(String username) {
        PublicKeyCredentialUserEntity user = users.findByUsername(username);
        if (user == null) {
            return;
        }
        for (CredentialRecord r : credentials.findByUserId(user.getId())) {
            credentials.delete(r.getCredentialId());
        }
        users.delete(user.getId());
    }

    /** Peeks at the user name a pending registration was started for, without using it up. */
    public String pendingRegistrationUser(String body) {
        JsonNode root = parse(body);
        Pending<PublicKeyCredentialCreationOptions> p = registrations.get(root.path("requestId").asString(""));
        if (p == null || p.expires().isBefore(clock.instant())) {
            throw new ApiExceptions.BadRequest("This passkey request expired. Start again.");
        }
        return p.options().getUser().getName();
    }

    /** Body: {"requestId": "...", "publicKey": {"credential": {...}, "label": "..."}} */
    public PasskeyView finishRegistration(Authentication admin, String body) {
        return finishRegistration(admin.getName(), body);
    }

    /** Same as {@link #finishRegistration(Authentication, String)}, for a known user name. */
    public PasskeyView finishRegistration(String username, String body) {
        JsonNode root = parse(body);
        PublicKeyCredentialCreationOptions options = take(registrations, root.path("requestId").asString(""));
        if (!options.getUser().getName().equals(username)) {
            throw new ApiExceptions.BadRequest("This registration was started by another account.");
        }
        RelyingPartyPublicKey publicKey;
        try {
            publicKey = json.treeToValue(root.path("publicKey"), RelyingPartyPublicKey.class);
        } catch (RuntimeException e) {
            throw new ApiExceptions.BadRequest("The passkey response is not valid.");
        }
        String label = publicKey.getLabel() == null ? "" : publicKey.getLabel().strip();
        if (label.isEmpty() || label.length() > MAX_LABEL) {
            throw new ApiExceptions.BadRequest("Give the passkey a name of 1 to " + MAX_LABEL + " characters.");
        }
        try {
            CredentialRecord saved = relyingParty.registerCredential(
                    new ImmutableRelyingPartyRegistrationRequest(options, new RelyingPartyPublicKey(publicKey.getCredential(), label)));
            return view(saved);
        } catch (RuntimeException e) {
            log.info("Passkey registration rejected: {}", e.toString());
            throw new ApiExceptions.BadRequest("The passkey could not be verified. Try again.");
        }
    }

    // ---- Sign-in (no session yet) ----

    public Started startLogin() {
        Authentication anonymous = new AnonymousAuthenticationToken("passkey", "anonymous",
                AuthorityUtils.createAuthorityList("ROLE_ANONYMOUS"));
        PublicKeyCredentialRequestOptions options = relyingParty
                .createCredentialRequestOptions(new ImmutablePublicKeyCredentialRequestOptionsRequest(anonymous));
        String id = remember(logins, options);
        return new Started(id, json.writeValueAsString(options));
    }

    /**
     * Body: {"requestId": "...", "credential": {...}}. Returns the username the passkey belongs to.
     *
     * @throws PasskeyLoginFailed when the passkey is unknown or its signature does not verify
     */
    public String finishLogin(String body) {
        JsonNode root = parse(body);
        PublicKeyCredentialRequestOptions options = take(logins, root.path("requestId").asString(""));
        try {
            PublicKeyCredential<AuthenticatorAssertionResponse> credential =
                    json.readerFor(assertionType).readValue(root.path("credential"));
            PublicKeyCredentialUserEntity user = relyingParty.authenticate(new RelyingPartyAuthenticationRequest(options, credential));
            return user.getName();
        } catch (RuntimeException e) {
            log.info("Passkey sign-in rejected: {}", e.toString());
            throw new PasskeyLoginFailed();
        }
    }

    /** Thrown when a passkey sign-in does not verify. */
    public static class PasskeyLoginFailed extends RuntimeException {
        PasskeyLoginFailed() {
            super("Passkey sign-in failed");
        }
    }

    // ---- Management ----

    public List<PasskeyView> list(String username) {
        PublicKeyCredentialUserEntity user = users.findByUsername(username);
        if (user == null) {
            return List.of();
        }
        return credentials.findByUserId(user.getId()).stream()
                .map(PasskeyService::view)
                .sorted(Comparator.comparing(PasskeyView::created, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    public void delete(String username, String credentialId) {
        PublicKeyCredentialUserEntity user = users.findByUsername(username);
        Bytes id;
        try {
            id = Bytes.fromBase64(credentialId);
        } catch (RuntimeException e) {
            throw ApiExceptions.notFound("Passkey");
        }
        CredentialRecord record = credentials.findByCredentialId(id);
        if (user == null || record == null || !record.getUserEntityUserId().equals(user.getId())) {
            throw ApiExceptions.notFound("Passkey");
        }
        credentials.delete(id);
    }

    // ---- Helpers ----

    private static PasskeyView view(CredentialRecord r) {
        List<String> transports = r.getTransports() == null ? List.of()
                : r.getTransports().stream().map(t -> t.getValue()).sorted().toList();
        return new PasskeyView(r.getCredentialId().toBase64UrlString(), r.getLabel(), r.getCreated(), r.getLastUsed(),
                r.isBackupEligible(), transports);
    }

    private JsonNode parse(String body) {
        try {
            JsonNode node = json.readTree(body == null ? "" : body);
            if (node == null || !node.isObject()) {
                throw new ApiExceptions.BadRequest("Expected a JSON object.");
            }
            return node;
        } catch (ApiExceptions.BadRequest e) {
            throw e;
        } catch (RuntimeException e) {
            throw new ApiExceptions.BadRequest("Expected a JSON object.");
        }
    }

    private <T> String remember(Map<String, Pending<T>> store, T options) {
        Instant now = clock.instant();
        if (store.size() >= MAX_PENDING) {
            store.values().removeIf(p -> p.expires().isBefore(now));
            if (store.size() >= MAX_PENDING) {
                throw new ApiExceptions.TooManyRequests("Too many passkey requests. Try again in a few minutes.");
            }
        }
        byte[] raw = new byte[24];
        random.nextBytes(raw);
        String id = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        store.put(id, new Pending<>(options, now.plus(CEREMONY_TTL)));
        return id;
    }

    /** Removes and returns a pending ceremony, so each challenge can be answered only once. */
    private <T> T take(Map<String, Pending<T>> store, String id) {
        Pending<T> pending = id.isEmpty() ? null : store.remove(id);
        if (pending == null || pending.expires().isBefore(clock.instant())) {
            throw new ApiExceptions.BadRequest("This passkey request expired. Start again.");
        }
        return pending.options();
    }

    /**
     * {"requestId": ..., "options": ...} for the browser. The id is base64url (no characters that need
     * escaping) and the options are already JSON.
     */
    public static String startedJson(Started started) {
        return "{\"requestId\":\"" + started.requestId() + "\",\"options\":" + started.optionsJson() + "}";
    }
}
