package dev.devshastra.learn;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import dev.devshastra.config.DevShastraProperties;
import tools.jackson.databind.JsonNode;

/**
 * Google sign-in for learners: OpenID Connect authorization code flow with PKCE and a nonce.
 * Endpoints come from https://accounts.google.com/.well-known/openid-configuration.
 * Only the "openid profile" scopes are asked for, so Google shares no email address.
 */
@Component
public class GoogleSignIn {

    static final String AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
    static final String TOKEN = "https://oauth2.googleapis.com/token";
    static final String JWKS = "https://www.googleapis.com/oauth2/v3/certs";
    static final List<String> ISSUERS = List.of("https://accounts.google.com", "accounts.google.com");

    /** What we learn about the person: Google's stable subject id and a display name. */
    public record GoogleUser(String subject, String name) {
    }

    public static class GoogleSignInFailed extends RuntimeException {
        GoogleSignInFailed(String message) {
            super(message);
        }
    }

    private final DevShastraProperties.Google config;
    private final String redirectUri;
    private final SecureRandom random = new SecureRandom();
    private final RestClient http;
    private volatile JwtDecoder decoder;

    public GoogleSignIn(DevShastraProperties props) {
        this.config = props.google();
        this.redirectUri = props.web().siteUrl().replaceAll("/+$", "") + "/api/auth/google/callback";
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().requestFactory(factory).build();
    }

    public boolean enabled() {
        return config.enabled();
    }

    /** Random URL-safe value for state, nonce and the PKCE verifier. */
    public String randomToken() {
        byte[] b = new byte[32];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public String authorizationUrl(String state, String nonce, String verifier) {
        return AUTHORIZE + "?" + query(Map.of(
                "client_id", config.clientId(),
                "redirect_uri", redirectUri,
                "response_type", "code",
                "scope", "openid profile",
                "state", state,
                "nonce", nonce,
                "code_challenge", challenge(verifier),
                "code_challenge_method", "S256",
                "prompt", "select_account"));
    }

    /** Exchanges the code for an ID token and verifies it (signature, issuer, audience, expiry, nonce). */
    public GoogleUser exchange(String code, String verifier, String nonce) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("code", code);
        form.add("client_id", config.clientId());
        form.add("client_secret", config.clientSecret());
        form.add("redirect_uri", redirectUri);
        form.add("grant_type", "authorization_code");
        form.add("code_verifier", verifier);
        JsonNode body;
        try {
            body = http.post().uri(TOKEN).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            throw new GoogleSignInFailed("Google did not accept the sign-in code.");
        }
        String idToken = body == null ? null : body.path("id_token").asString(null);
        if (idToken == null) {
            throw new GoogleSignInFailed("Google returned no ID token.");
        }
        Jwt jwt;
        try {
            jwt = decoder().decode(idToken);
        } catch (JwtException e) {
            throw new GoogleSignInFailed("The Google ID token is not valid.");
        }
        if (!nonce.equals(jwt.getClaimAsString("nonce"))) {
            throw new GoogleSignInFailed("The Google ID token does not match this sign-in.");
        }
        String name = jwt.getClaimAsString("name");
        if (name == null || name.isBlank()) {
            name = jwt.getClaimAsString("given_name");
        }
        return new GoogleUser(jwt.getSubject(), name == null || name.isBlank() ? "Learner" : name.strip());
    }

    private JwtDecoder decoder() {
        JwtDecoder d = decoder;
        if (d == null) {
            NimbusJwtDecoder nimbus = NimbusJwtDecoder.withJwkSetUri(JWKS).build();
            nimbus.setJwtValidator(validator(config.clientId()));
            decoder = d = nimbus;
        }
        return d;
    }

    static OAuth2TokenValidator<Jwt> validator(String clientId) {
        OAuth2TokenValidator<Jwt> issuer = jwt -> ISSUERS.contains(jwt.getClaimAsString("iss"))
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Wrong issuer", null));
        OAuth2TokenValidator<Jwt> audience = jwt -> jwt.getAudience() != null && jwt.getAudience().contains(clientId)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Wrong audience", null));
        return new DelegatingOAuth2TokenValidator<>(new JwtTimestampValidator(), issuer, audience);
    }

    static String challenge(String verifier) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String query(Map<String, String> params) {
        StringBuilder sb = new StringBuilder();
        params.forEach((k, v) -> {
            if (!sb.isEmpty()) {
                sb.append('&');
            }
            sb.append(k).append('=').append(URLEncoder.encode(v, StandardCharsets.UTF_8));
        });
        return sb.toString();
    }
}
