package dev.devshastra.security;

import java.security.Principal;
import java.time.Instant;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/admin/auth")
public class AuthController {

    public record LoginRequest(@NotBlank @Size(max = 100) String username,
            @NotBlank @Size(max = 200) String password) {
    }

    public record LoginResponse(String token, Instant expiresAt, String username) {
    }

    public record Me(String username) {
    }

    private final AdminCredentials credentials;
    private final LoginRateLimiter rateLimiter;
    private final TokenIssuer tokens;

    public AuthController(AdminCredentials credentials, LoginRateLimiter rateLimiter, TokenIssuer tokens) {
        this.credentials = credentials;
        this.rateLimiter = rateLimiter;
        this.tokens = tokens;
    }

    @PostMapping("/login")
    LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        String client = http.getRemoteAddr();
        rateLimiter.checkAllowed(client);
        if (!credentials.matches(request.username(), request.password())) {
            rateLimiter.recordFailure(client);
            // Same message whether the username or the password was wrong.
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Wrong username or password");
        }
        rateLimiter.reset(client);
        TokenIssuer.IssuedToken t = tokens.issue(request.username(), "pwd");
        return new LoginResponse(t.token(), t.expiresAt(), t.username());
    }

    @GetMapping("/me")
    Me me(Principal principal) {
        return new Me(principal.getName());
    }
}
