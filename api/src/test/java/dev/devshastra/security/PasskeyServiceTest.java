package dev.devshastra.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.web.webauthn.management.MapPublicKeyCredentialUserEntityRepository;
import org.springframework.security.web.webauthn.management.MapUserCredentialRepository;

import com.webauthn4j.data.AttestationConveyancePreference;
import com.webauthn4j.data.AuthenticatorAssertionResponse;
import com.webauthn4j.data.AuthenticatorAttestationResponse;
import com.webauthn4j.data.AuthenticatorSelectionCriteria;
import com.webauthn4j.data.PublicKeyCredential;
import com.webauthn4j.data.PublicKeyCredentialCreationOptions;
import com.webauthn4j.data.PublicKeyCredentialParameters;
import com.webauthn4j.data.PublicKeyCredentialRequestOptions;
import com.webauthn4j.data.PublicKeyCredentialRpEntity;
import com.webauthn4j.data.PublicKeyCredentialType;
import com.webauthn4j.data.PublicKeyCredentialUserEntity;
import com.webauthn4j.data.ResidentKeyRequirement;
import com.webauthn4j.data.UserVerificationRequirement;
import com.webauthn4j.data.attestation.statement.COSEAlgorithmIdentifier;
import com.webauthn4j.data.client.Origin;
import com.webauthn4j.data.client.challenge.DefaultChallenge;
import com.webauthn4j.test.authenticator.webauthn.NoneAttestationAuthenticator;
import com.webauthn4j.test.authenticator.webauthn.WebAuthnAuthenticatorAdaptor;
import com.webauthn4j.test.client.ClientPlatform;

import dev.devshastra.common.ApiExceptions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Full passkey ceremonies against {@link PasskeyService}, with webauthn4j's software authenticator
 * standing in for Windows Hello, Google Password Manager or a security key.
 */
class PasskeyServiceTest {

    private static final String SITE = "http://localhost:3000";
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder UNB64 = Base64.getUrlDecoder();

    private final MutableClock clock = new MutableClock();
    private final Authentication admin = new UsernamePasswordAuthenticationToken("admin", null,
            AuthorityUtils.createAuthorityList("SCOPE_admin"));
    private PasskeyService service;
    private ClientPlatform device;

    @BeforeEach
    void setUp() {
        service = new PasskeyService(new MapPublicKeyCredentialUserEntityRepository(), new MapUserCredentialRepository(),
                SITE, clock);
        device = newDevice(SITE);
    }

    @Test
    void creationOptionsWorkOnAnyDevice() {
        JsonNode options = options(service.startRegistration(admin));
        assertThat(options.path("rp").path("id").asString()).isEqualTo("localhost");
        // No attachment: Windows Hello PIN, password managers, phones and security keys are all offered.
        assertThat(options.path("authenticatorSelection").has("authenticatorAttachment")).isFalse();
        assertThat(options.path("authenticatorSelection").path("residentKey").asString()).isEqualTo("required");
        assertThat(options.path("authenticatorSelection").path("userVerification").asString()).isEqualTo("required");
        List<Integer> algs = new ArrayList<>();
        options.path("pubKeyCredParams").forEach(p -> algs.add(p.path("alg").asInt()));
        assertThat(algs).contains(-7, -8, -257); // ES256, EdDSA, RS256 (Windows Hello)
    }

    @Test
    void registerThenSignInWithoutUsername() {
        PasskeyService.PasskeyView added = register("Windows Hello");
        assertThat(added.label()).isEqualTo("Windows Hello");
        assertThat(service.list("admin")).extracting(PasskeyService.PasskeyView::id).containsExactly(added.id());

        PasskeyService.Started login = service.startLogin();
        JsonNode options = options(login);
        assertThat(options.path("userVerification").asString()).isEqualTo("required");
        assertThat(options.path("allowCredentials")).isEmpty(); // discoverable: no username needed

        assertThat(service.finishLogin(assertion(login))).isEqualTo("admin");
        assertThat(service.list("admin").getFirst().lastUsed()).isNotNull();
    }

    @Test
    void aChallengeCanBeAnsweredOnlyOnce() {
        register("Key");
        PasskeyService.Started login = service.startLogin();
        String body = assertion(login);
        service.finishLogin(body);
        assertThatThrownBy(() -> service.finishLogin(body)).isInstanceOf(ApiExceptions.BadRequest.class);
    }

    @Test
    void anExpiredChallengeIsRejected() {
        register("Key");
        PasskeyService.Started login = service.startLogin();
        String body = assertion(login);
        clock.advance(PasskeyService.CEREMONY_TTL.plusSeconds(1));
        assertThatThrownBy(() -> service.finishLogin(body)).isInstanceOf(ApiExceptions.BadRequest.class);
    }

    @Test
    void aPasskeyForAnotherSiteIsRejected() {
        register("Key");
        PasskeyService.Started login = service.startLogin();
        // The same device, but the browser reports a look-alike site as the origin.
        device.setOrigin(new Origin("http://evil.example:3000"));
        assertThatThrownBy(() -> service.finishLogin(assertion(login, device)))
                .isInstanceOf(PasskeyService.PasskeyLoginFailed.class);
    }

    @Test
    void anUnknownPasskeyIsRejected() {
        register("Key");
        PasskeyService.Started login = service.startLogin();
        ClientPlatform stranger = newDevice(SITE);
        // The stranger's own credential, made for a different relying party session.
        PasskeyService other = new PasskeyService(new MapPublicKeyCredentialUserEntityRepository(),
                new MapUserCredentialRepository(), SITE, clock);
        PasskeyService.Started reg = other.startRegistration(admin);
        stranger.create(toWebauthn4j(options(reg)));
        assertThatThrownBy(() -> service.finishLogin(assertion(login, stranger)))
                .isInstanceOf(PasskeyService.PasskeyLoginFailed.class);
    }

    @Test
    void labelsAreRequiredAndDeleteRemovesThePasskey() {
        assertThatThrownBy(() -> register(" ")).isInstanceOf(ApiExceptions.BadRequest.class);
        PasskeyService.PasskeyView added = register("Phone");
        assertThatThrownBy(() -> service.delete("someone-else", added.id())).isInstanceOf(ApiExceptions.NotFound.class);
        service.delete("admin", added.id());
        assertThat(service.list("admin")).isEmpty();
    }

    // ---- Browser stand-in: does what web/src/app/admin/_lib/passkeys.ts does ----

    @Test
    void aNewLearnerRegistersWithAReadableNameAndCanBeDeleted() {
        String username = "Asha (0a1b2c3d)";
        PasskeyService.Started started = service.startNewUserRegistration(username, "Asha");
        JsonNode user = options(started).path("user");
        assertThat(user.path("name").asString()).isEqualTo(username);
        assertThat(user.path("displayName").asString()).isEqualTo("Asha");
        assertThatThrownBy(() -> service.startNewUserRegistration(username, "Asha"))
                .isInstanceOf(ApiExceptions.Conflict.class);

        // Asha's registration is never finished. Her credential lives on another device, so the assertion
        // below cannot pick it: which credential a device signs with depends on hash order, which varies by OS.
        String body = registrationBody(started, "Phone", newDevice(SITE));
        assertThat(service.pendingRegistrationUser(body)).isEqualTo(username);
        assertThatThrownBy(() -> service.finishRegistration("someone-else", body))
                .isInstanceOf(ApiExceptions.BadRequest.class);
        PasskeyService.Started again = service.startNewUserRegistration("Ravi (00000001)", "Ravi");
        service.finishRegistration("Ravi (00000001)", registrationBody(again, "Laptop", device));

        PasskeyService.Started login = service.startLogin();
        assertThat(service.finishLogin(assertion(login))).isEqualTo("Ravi (00000001)");

        service.deleteUser("Ravi (00000001)");
        assertThat(service.list("Ravi (00000001)")).isEmpty();
        PasskeyService.Started after = service.startLogin();
        assertThatThrownBy(() -> service.finishLogin(assertion(after)))
                .isInstanceOf(PasskeyService.PasskeyLoginFailed.class);
    }

    private String registrationBody(PasskeyService.Started started, String label, ClientPlatform platform) {
        PublicKeyCredential<AuthenticatorAttestationResponse, ?> cred = platform.create(toWebauthn4j(options(started)));
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("attestationObject", B64.encodeToString(cred.getResponse().getAttestationObject()));
        response.put("clientDataJSON", B64.encodeToString(cred.getResponse().getClientDataJSON()));
        response.put("transports", List.of("internal"));
        Map<String, Object> credential = credentialJson(cred.getRawId(), response);
        return JSON.writeValueAsString(Map.of("requestId", started.requestId(),
                "publicKey", Map.of("credential", credential, "label", label)));
    }

    private PasskeyService.PasskeyView register(String label) {
        PasskeyService.Started started = service.startRegistration(admin);
        PublicKeyCredential<AuthenticatorAttestationResponse, ?> cred = device.create(toWebauthn4j(options(started)));
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("attestationObject", B64.encodeToString(cred.getResponse().getAttestationObject()));
        response.put("clientDataJSON", B64.encodeToString(cred.getResponse().getClientDataJSON()));
        response.put("transports", List.of("internal"));
        Map<String, Object> credential = credentialJson(cred.getRawId(), response);
        Map<String, Object> body = Map.of("requestId", started.requestId(),
                "publicKey", Map.of("credential", credential, "label", label));
        return service.finishRegistration(admin, JSON.writeValueAsString(body));
    }

    private String assertion(PasskeyService.Started login) {
        return assertion(login, device);
    }

    private String assertion(PasskeyService.Started login, ClientPlatform platform) {
        JsonNode o = options(login);
        PublicKeyCredentialRequestOptions options = new PublicKeyCredentialRequestOptions(
                new DefaultChallenge(UNB64.decode(o.path("challenge").asString())), 300_000L,
                o.path("rpId").asString(), List.of(), UserVerificationRequirement.REQUIRED, null);
        PublicKeyCredential<AuthenticatorAssertionResponse, ?> cred = platform.get(options);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("authenticatorData", B64.encodeToString(cred.getResponse().getAuthenticatorData()));
        response.put("clientDataJSON", B64.encodeToString(cred.getResponse().getClientDataJSON()));
        response.put("signature", B64.encodeToString(cred.getResponse().getSignature()));
        response.put("userHandle", B64.encodeToString(cred.getResponse().getUserHandle()));
        return JSON.writeValueAsString(Map.of("requestId", login.requestId(),
                "credential", credentialJson(cred.getRawId(), response)));
    }

    private static Map<String, Object> credentialJson(byte[] rawId, Map<String, Object> response) {
        Map<String, Object> credential = new LinkedHashMap<>();
        credential.put("id", B64.encodeToString(rawId));
        credential.put("rawId", B64.encodeToString(rawId));
        credential.put("response", response);
        credential.put("type", "public-key");
        credential.put("clientExtensionResults", Map.of());
        credential.put("authenticatorAttachment", "platform");
        return credential;
    }

    private static PublicKeyCredentialCreationOptions toWebauthn4j(JsonNode o) {
        List<PublicKeyCredentialParameters> params = new ArrayList<>();
        o.path("pubKeyCredParams").forEach(p -> params.add(new PublicKeyCredentialParameters(
                PublicKeyCredentialType.PUBLIC_KEY, COSEAlgorithmIdentifier.create(p.path("alg").asLong()))));
        JsonNode user = o.path("user");
        return new PublicKeyCredentialCreationOptions(
                new PublicKeyCredentialRpEntity(o.path("rp").path("id").asString(), o.path("rp").path("name").asString()),
                new PublicKeyCredentialUserEntity(UNB64.decode(user.path("id").asString()), user.path("name").asString(),
                        user.path("displayName").asString()),
                new DefaultChallenge(UNB64.decode(o.path("challenge").asString())), params, 300_000L, List.of(),
                new AuthenticatorSelectionCriteria(null, ResidentKeyRequirement.REQUIRED, UserVerificationRequirement.REQUIRED),
                AttestationConveyancePreference.NONE, null);
    }

    private static JsonNode options(PasskeyService.Started started) {
        JsonNode root = JSON.readTree(PasskeyService.startedJson(started));
        assertThat(root.path("requestId").asString()).isEqualTo(started.requestId());
        return root.path("options");
    }

    private static ClientPlatform newDevice(String origin) {
        return new ClientPlatform(new Origin(origin), new WebAuthnAuthenticatorAdaptor(new NoneAttestationAuthenticator()));
    }

    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-10T10:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }
    }
}
