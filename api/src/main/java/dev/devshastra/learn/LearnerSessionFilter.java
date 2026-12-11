package dev.devshastra.learn;

import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Guards cookie-authenticated learner endpoints.
 * <ul>
 * <li>{@code /api/me/**} needs a valid session cookie for an existing learner; the id is put in the
 * request attribute {@link #LEARNER}.</li>
 * <li>Unsafe methods on {@code /api/me/**} and {@code /api/auth/**} must send an {@code Origin} equal to
 * the site's origin. With SameSite=Lax cookies this stops cross-site request forgery.</li>
 * </ul>
 */
@Component
public class LearnerSessionFilter extends OncePerRequestFilter {

    public static final String LEARNER = "devshastra.learner";
    private static final Set<String> SAFE = Set.of("GET", "HEAD", "OPTIONS");

    private final LearnerSessions sessions;
    private final LearnerStore learners;

    public LearnerSessionFilter(LearnerSessions sessions, LearnerStore learners) {
        this.sessions = sessions;
        this.learners = learners;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !(path.startsWith("/api/me") || path.startsWith("/api/auth/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!SAFE.contains(request.getMethod()) && !sessions.siteOrigin().equals(request.getHeader(HttpHeaders.ORIGIN))) {
            problem(response, HttpStatus.FORBIDDEN, "Forbidden", "This request must come from the DevShastra site.");
            return;
        }
        String path = request.getRequestURI();
        if (path.equals("/api/me") || path.startsWith("/api/me/")) {
            Optional<UUID> id = sessions.learnerId(request);
            if (id.isEmpty() || !learners.exists(id.get())) {
                response.addHeader(HttpHeaders.SET_COOKIE, sessions.clearSession().toString());
                if (path.equals("/api/me") && SAFE.contains(request.getMethod())) {
                    // "Who am I?" from a guest is a normal answer, not an error: 204 means no account.
                    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
                    response.setStatus(HttpStatus.NO_CONTENT.value());
                    return;
                }
                problem(response, HttpStatus.UNAUTHORIZED, "Not signed in", "Sign in to use this.");
                return;
            }
            learners.touch(id.get());
            request.setAttribute(LEARNER, id.get());
        }
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        chain.doFilter(request, response);
    }

    private static void problem(HttpServletResponse response, HttpStatus status, String title, String detail)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType("application/problem+json");
        response.getWriter().write("{\"title\":\"" + title + "\",\"status\":" + status.value() + ",\"detail\":\"" + detail
                + "\"}");
    }
}
