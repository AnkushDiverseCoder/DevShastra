package dev.devshastra.learn;

import java.net.URI;
import java.security.SecureRandom;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.security.AdminCredentials;
import dev.devshastra.security.LoginRateLimiter;
import dev.devshastra.security.PasskeyService;
import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Learner sign-up and sign-in: passkey or Google. Successful sign-in sets the session cookie. */
@RestController
public class LearnerAuthController {

    private static final Logger log = LoggerFactory.getLogger(LearnerAuthController.class);
    static final int MAX_NAME = 60;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Providers(boolean passkey, boolean google) {
    }

    public record SignedIn(String id, String displayName, boolean created) {
    }

    private final PasskeyService passkeys;
    private final GoogleSignIn google;
    private final LearnerSessions sessions;
    private final LearnerStore learners;
    private final LoginRateLimiter rateLimiter;
    private final AdminCredentials admin;
    private final TransactionTemplate tx;
    private final JsonMapper json;

    public LearnerAuthController(PasskeyService passkeys, GoogleSignIn google, LearnerSessions sessions,
            LearnerStore learners, LoginRateLimiter rateLimiter, AdminCredentials admin, TransactionTemplate tx,
            JsonMapper json) {
        this.passkeys = passkeys;
        this.google = google;
        this.sessions = sessions;
        this.learners = learners;
        this.rateLimiter = rateLimiter;
        this.admin = admin;
        this.tx = tx;
        this.json = json;
    }

    @GetMapping("/api/auth/providers")
    Providers providers() {
        return new Providers(true, google.enabled());
    }

    // ---- Passkey sign-up ----

    /** Body: {"displayName": "..."}. Returns WebAuthn creation options. */
    @PostMapping(path = "/api/auth/passkey/register/options", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> registerOptions(@RequestBody JsonNode body, HttpServletRequest http) {
        rateLimiter.checkAllowed(http.getRemoteAddr());
        String name = displayName(body.path("displayName").asString(""));
        // The WebAuthn user name is what the browser's passkey picker shows: the name plus a short id.
        String username = name + " (" + String.format("%08x", RANDOM.nextInt()) + ")";
        if (username.equals(admin.username())) {
            throw new ApiExceptions.BadRequest("Pick another name.");
        }
        return ResponseEntity.ok(PasskeyService.startedJson(passkeys.startNewUserRegistration(username, name)));
    }

    /** Body: {"requestId": "...", "publicKey": {"credential": {...}, "label": "..."}}. Creates the learner. */
    @PostMapping(path = "/api/auth/passkey/register", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<SignedIn> register(@RequestBody String body, HttpServletRequest http) {
        rateLimiter.checkAllowed(http.getRemoteAddr());
        String username = passkeys.pendingRegistrationUser(body);
        try {
            passkeys.finishRegistration(username, body);
        } catch (RuntimeException e) {
            passkeys.deleteUser(username);
            throw e;
        }
        String displayName = username.replaceFirst(" \\([0-9a-f]{8}\\)$", "");
        LearnerStore.Learner learner = tx.execute(s -> learners.create(displayName, "passkey", username));
        return signedIn(learner.id(), learner.displayName(), true);
    }

    // ---- Passkey sign-in ----

    @PostMapping(path = "/api/auth/passkey/options", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> loginOptions(HttpServletRequest http) {
        rateLimiter.checkAllowed(http.getRemoteAddr());
        return ResponseEntity.ok(PasskeyService.startedJson(passkeys.startLogin()));
    }

    @PostMapping(path = "/api/auth/passkey", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<SignedIn> login(@RequestBody String body, HttpServletRequest http) {
        String client = http.getRemoteAddr();
        rateLimiter.checkAllowed(client);
        String username;
        try {
            username = passkeys.finishLogin(body);
        } catch (PasskeyService.PasskeyLoginFailed e) {
            rateLimiter.recordFailure(client);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "That passkey was not accepted.");
        }
        Optional<UUID> id = learners.findByIdentity("passkey", username);
        if (id.isEmpty()) {
            // For example the admin's passkey, or a sign-up that never finished.
            rateLimiter.recordFailure(client);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "No learner account uses that passkey.");
        }
        rateLimiter.reset(client);
        LearnerStore.Learner learner = learners.find(id.get()).orElseThrow();
        return signedIn(learner.id(), learner.displayName(), false);
    }

    // ---- Google ----

    @GetMapping("/api/auth/google/start")
    ResponseEntity<Void> googleStart(@RequestParam(defaultValue = "/learn") String next) {
        if (!google.enabled()) {
            throw new ApiExceptions.NotFound("Google sign-in is not configured");
        }
        String state = google.randomToken();
        String nonce = google.randomToken();
        String verifier = google.randomToken();
        return ResponseEntity.status(HttpStatus.FOUND)
                .header(HttpHeaders.SET_COOKIE, sessions.oauthCookie(Map.of("state", state, "nonce", nonce,
                        "verifier", verifier, "next", safeNext(next))).toString())
                .location(URI.create(google.authorizationUrl(state, nonce, verifier)))
                .build();
    }

    @GetMapping("/api/auth/google/callback")
    ResponseEntity<Void> googleCallback(@RequestParam(required = false) String code,
            @RequestParam(required = false) String state, @RequestParam(required = false) String error,
            HttpServletRequest http) {
        Optional<Map<String, Object>> saved = sessions.oauthState(http);
        String next = saved.map(m -> String.valueOf(m.getOrDefault("next", "/learn"))).map(LearnerAuthController::safeNext)
                .orElse("/learn");
        if (error != null || code == null || saved.isEmpty() || state == null || !state.equals(saved.get().get("state"))) {
            return redirect("/signin?error=google", null, next);
        }
        try {
            GoogleSignIn.GoogleUser user = google.exchange(code, String.valueOf(saved.get().get("verifier")),
                    String.valueOf(saved.get().get("nonce")));
            boolean[] created = {false};
            UUID id = tx.execute(s -> learners.findByIdentity("google", user.subject()).orElseGet(() -> {
                created[0] = true;
                return learners.create(displayName(user.name()), "google", user.subject()).id();
            }));
            return redirect(next + (next.contains("?") ? "&" : "?") + "signedin=" + (created[0] ? "new" : "1"), id, next);
        } catch (GoogleSignIn.GoogleSignInFailed e) {
            log.info("Google sign-in failed: {}", e.getMessage());
            return redirect("/signin?error=google", null, next);
        }
    }

    // ---- Sign-out ----

    @PostMapping("/api/auth/signout")
    ResponseEntity<Void> signOut() {
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, sessions.clearSession().toString()).build();
    }

    // ---- Helpers ----

    private ResponseEntity<SignedIn> signedIn(UUID id, String name, boolean created) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, sessions.sessionCookie(id).toString())
                .body(new SignedIn(id.toString(), name, created));
    }

    private ResponseEntity<Void> redirect(String location, UUID learner, String next) {
        ResponseEntity.BodyBuilder b = ResponseEntity.status(HttpStatus.FOUND).location(URI.create(location))
                .header(HttpHeaders.SET_COOKIE, sessions.clearOauth().toString());
        if (learner != null) {
            b.header(HttpHeaders.SET_COOKIE, sessions.sessionCookie(learner).toString());
        }
        return b.build();
    }

    /** Only same-site paths: "/x", never "//host" or "https://...". */
    static String safeNext(String next) {
        if (next == null || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.length() > 300
                || next.chars().anyMatch(c -> c < 0x20)) {
            return "/learn";
        }
        return next;
    }

    static String displayName(String raw) {
        String name = raw == null ? "" : raw.strip().replaceAll("\\s+", " ").replaceAll("[\\p{Cntrl}<>]", "");
        if (name.isEmpty()) {
            throw new ApiExceptions.BadRequest("Enter a name of 1 to " + MAX_NAME + " characters.");
        }
        return name.length() > MAX_NAME ? name.substring(0, MAX_NAME).strip() : name;
    }
}
