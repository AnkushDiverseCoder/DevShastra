package dev.devshastra.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.Name;

@ConfigurationProperties(prefix = "devshastra")
public record DevShastraProperties(Content content, @Name("public") Public publicSite, Admin admin, Web web) {

    public record Content(String dir, boolean seedIfEmpty) {
    }

    public record Public(boolean showDrafts) {
    }

    public record Admin(String username, String password, String jwtSecret, Duration tokenTtl) {
    }

    public record Web(String internalUrl, String revalidateSecret, String siteUrl) {
    }

    public DevShastraProperties {
        if (publicSite == null) {
            publicSite = new Public(false);
        }
    }
}
