package dev.devshastra.security;

import java.time.Instant;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Component;

import dev.devshastra.config.DevShastraProperties;

/** Issues the short-lived admin JWT, after a password or a passkey sign-in. */
@Component
public class TokenIssuer {

    public record IssuedToken(String token, Instant expiresAt, String username) {
    }

    private final JwtEncoder encoder;
    private final DevShastraProperties props;

    public TokenIssuer(JwtEncoder encoder, DevShastraProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    public IssuedToken issue(String username, String method) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(props.admin().tokenTtl());
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("devshastra")
                .subject(username)
                .issuedAt(now)
                .expiresAt(expiresAt)
                .claim("scope", "admin")
                .claim("amr", method)
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new IssuedToken(token, expiresAt, username);
    }
}
