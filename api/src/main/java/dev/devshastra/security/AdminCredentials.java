package dev.devshastra.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import dev.devshastra.config.DevShastraProperties;

/**
 * The single admin account, configured through environment variables. The password is hashed
 * with BCrypt at startup and the plain value is not kept.
 */
@Component
public class AdminCredentials {

    private static final Logger log = LoggerFactory.getLogger(AdminCredentials.class);
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final String username;
    private final String passwordHash;
    private final PasswordEncoder encoder;

    public AdminCredentials(DevShastraProperties props, PasswordEncoder encoder) {
        this.encoder = encoder;
        this.username = props.admin().username();
        String password = props.admin().password();
        if (password == null || password.isBlank()) {
            log.warn("DEVSHASTRA_ADMIN_PASSWORD is not set: the admin console is disabled.");
            this.passwordHash = null;
        } else if (password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalStateException(
                    "DEVSHASTRA_ADMIN_PASSWORD must be at least " + MIN_PASSWORD_LENGTH + " characters long");
        } else {
            this.passwordHash = encoder.encode(password);
        }
    }

    /** The configured admin username. */
    public String username() {
        return username;
    }

    /** False when no admin password is configured: the admin console is then disabled entirely. */
    public boolean isEnabled() {
        return passwordHash != null;
    }

    public boolean matches(String user, String password) {
        if (passwordHash == null) {
            return false;
        }
        boolean userOk = MessageDigest.isEqual(username.getBytes(StandardCharsets.UTF_8),
                user.getBytes(StandardCharsets.UTF_8));
        // Always run BCrypt so a wrong username takes as long as a wrong password.
        boolean passwordOk = encoder.matches(password, passwordHash);
        return userOk && passwordOk;
    }
}
