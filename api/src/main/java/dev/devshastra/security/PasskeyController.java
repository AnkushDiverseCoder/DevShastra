package dev.devshastra.security;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import dev.devshastra.security.AuthController.LoginResponse;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Passkey endpoints. Sign-in is public (it is how you get a token); adding, listing and removing
 * passkeys needs a signed-in admin.
 */
@RestController
public class PasskeyController {

    private final PasskeyService passkeys;
    private final AdminCredentials admin;
    private final LoginRateLimiter rateLimiter;
    private final TokenIssuer tokens;

    public PasskeyController(PasskeyService passkeys, AdminCredentials admin, LoginRateLimiter rateLimiter,
            TokenIssuer tokens) {
        this.passkeys = passkeys;
        this.admin = admin;
        this.rateLimiter = rateLimiter;
        this.tokens = tokens;
    }

    // ---- Sign-in ----

    @PostMapping(path = "/api/admin/auth/passkey/options", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> loginOptions(HttpServletRequest http) {
        requireEnabled();
        rateLimiter.checkAllowed(http.getRemoteAddr());
        return ResponseEntity.ok(PasskeyService.startedJson(passkeys.startLogin()));
    }

    @PostMapping(path = "/api/admin/auth/passkey", consumes = MediaType.APPLICATION_JSON_VALUE)
    LoginResponse login(@RequestBody String body, HttpServletRequest http) {
        requireEnabled();
        String client = http.getRemoteAddr();
        rateLimiter.checkAllowed(client);
        String username;
        try {
            username = passkeys.finishLogin(body);
        } catch (PasskeyService.PasskeyLoginFailed e) {
            rateLimiter.recordFailure(client);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "That passkey was not accepted.");
        }
        // A passkey saved for an earlier admin username does not grant access.
        if (!username.equals(admin.username())) {
            rateLimiter.recordFailure(client);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "That passkey was not accepted.");
        }
        rateLimiter.reset(client);
        TokenIssuer.IssuedToken t = tokens.issue(username, "hwk");
        return new LoginResponse(t.token(), t.expiresAt(), t.username());
    }

    // ---- Management (signed in) ----

    @GetMapping("/api/admin/passkeys")
    List<PasskeyService.PasskeyView> list(Authentication auth) {
        return passkeys.list(auth.getName());
    }

    @PostMapping(path = "/api/admin/passkeys/options", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> registrationOptions(Authentication auth) {
        return ResponseEntity.ok(PasskeyService.startedJson(passkeys.startRegistration(auth)));
    }

    @PostMapping(path = "/api/admin/passkeys", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    PasskeyService.PasskeyView register(Authentication auth, @RequestBody String body) {
        return passkeys.finishRegistration(auth, body);
    }

    @DeleteMapping("/api/admin/passkeys/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(Authentication auth, @PathVariable String id) {
        passkeys.delete(auth.getName(), id);
    }

    private void requireEnabled() {
        if (!admin.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The admin console is not configured.");
        }
    }
}
