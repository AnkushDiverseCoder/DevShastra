package dev.devshastra.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "devshastra")
public record DevShastraProperties(Content content, Admin admin, Web web, Google google) {

    public record Content(String dir, boolean seedIfEmpty) {
    }

    public record Admin(String username, String password, String jwtSecret, Duration tokenTtl) {
    }

    public record Web(String internalUrl, String revalidateSecret, String siteUrl) {
    }

    /** Google sign-in for learners. Disabled when the client id or secret is blank. */
    public record Google(String clientId, String clientSecret) {
        public boolean enabled() {
            return clientId != null && !clientId.isBlank() && clientSecret != null && !clientSecret.isBlank();
        }
    }

    public DevShastraProperties {
        if (google == null) {
            google = new Google(null, null);
        }
    }
}
