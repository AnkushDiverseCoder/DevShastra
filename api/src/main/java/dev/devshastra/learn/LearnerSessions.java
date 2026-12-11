package dev.devshastra.learn;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.ResponseCookie;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Component;

import dev.devshastra.config.DevShastraProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Learner sessions: a signed JWT in an HttpOnly cookie. The same HMAC key signs admin tokens, but a
 * learner token carries audience "learner" and scope "learner", so it never grants admin access.
 * Short-lived signed cookies also carry the Google sign-in state (state, PKCE verifier, nonce).
 */
@Component
public class LearnerSessions {

    public static final String SESSION_COOKIE = "ds_session";
    public static final String OAUTH_COOKIE = "ds_oauth";
    static final Duration SESSION_TTL = Duration.ofDays(30);
    static final Duration OAUTH_TTL = Duration.ofMinutes(10);
    private static final String AUDIENCE = "learner";
    private static final String OAUTH_AUDIENCE = "oauth";

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final boolean secure;
    private final String siteOrigin;

    public LearnerSessions(JwtEncoder encoder, JwtDecoder decoder, DevShastraProperties props) {
        this.encoder = encoder;
        this.decoder = decoder;
        URI site = URI.create(props.web().siteUrl());
        this.secure = "https".equals(site.getScheme());
        this.siteOrigin = site.getScheme() + "://" + site.getHost() + (site.getPort() == -1 ? "" : ":" + site.getPort());
    }

    public String siteOrigin() {
        return siteOrigin;
    }

    public ResponseCookie sessionCookie(UUID learnerId) {
        Instant now = Instant.now();
        String token = sign(JwtClaimsSet.builder().issuer("devshastra").audience(List.of(AUDIENCE))
                .subject(learnerId.toString()).issuedAt(now).expiresAt(now.plus(SESSION_TTL)).claim("scope", "learner")
                .build());
        return cookie(SESSION_COOKIE, token, "/", SESSION_TTL);
    }

    public ResponseCookie clearSession() {
        return cookie(SESSION_COOKIE, "", "/", Duration.ZERO);
    }

    /** The learner id from a valid session cookie, if any. */
    public Optional<UUID> learnerId(HttpServletRequest request) {
        return read(request, SESSION_COOKIE, AUDIENCE).flatMap(jwt -> {
            try {
                return Optional.of(UUID.fromString(jwt.getSubject()));
            } catch (IllegalArgumentException e) {
                return Optional.empty();
            }
        });
    }

    public ResponseCookie oauthCookie(Map<String, String> claims) {
        Instant now = Instant.now();
        JwtClaimsSet.Builder b = JwtClaimsSet.builder().issuer("devshastra").audience(List.of(OAUTH_AUDIENCE))
                .issuedAt(now).expiresAt(now.plus(OAUTH_TTL));
        claims.forEach(b::claim);
        return cookie(OAUTH_COOKIE, sign(b.build()), "/api/auth/google", OAUTH_TTL);
    }

    public Optional<Map<String, Object>> oauthState(HttpServletRequest request) {
        return read(request, OAUTH_COOKIE, OAUTH_AUDIENCE).map(Jwt::getClaims);
    }

    public ResponseCookie clearOauth() {
        return cookie(OAUTH_COOKIE, "", "/api/auth/google", Duration.ZERO);
    }

    private Optional<Jwt> read(HttpServletRequest request, String name, String audience) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return Optional.empty();
        }
        for (Cookie c : cookies) {
            if (name.equals(c.getName()) && c.getValue() != null && !c.getValue().isBlank()) {
                try {
                    Jwt jwt = decoder.decode(c.getValue());
                    if (jwt.getAudience() != null && jwt.getAudience().contains(audience)) {
                        return Optional.of(jwt);
                    }
                } catch (JwtException e) {
                    return Optional.empty();
                }
            }
        }
        return Optional.empty();
    }

    private String sign(JwtClaimsSet claims) {
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private ResponseCookie cookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value).httpOnly(true).secure(secure).sameSite("Lax").path(path).maxAge(maxAge)
                .build();
    }
}
