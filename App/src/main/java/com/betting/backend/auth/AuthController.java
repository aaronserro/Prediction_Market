// com.betting.backend.auth.AuthController.java
package com.betting.backend.auth;
import com.betting.backend.auth.ratelimit.AuthRateLimiter;
import com.betting.backend.auth.mfa.AdminMfaService;
import com.betting.backend.auth.session.AuthSession;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.audit.AuditService;
import com.betting.backend.config.SecurityProperties;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import com.betting.backend.auth.dto.*;
import com.betting.backend.user.User;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.*;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.http.HttpHeaders;
import jakarta.servlet.http.Cookie;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/auth")
public class AuthController {

  public static final String AUTH_MODE_HEADER = "X-Auth-Mode";
  public static final String BEARER_AUTH_MODE = "bearer";

  private final AuthenticationManager authMgr;
  private final JwtUtil jwt;
  private final SignupService signupService;
  private final AuthRateLimiter rateLimiter;
  private final SecurityProperties securityProperties;
  private final AdminMfaService adminMfaService;
  private final AuditService auditService;
  private final AuthSessionService sessions;

  public AuthController(AuthenticationManager authMgr,
                        JwtUtil jwt,
                        SignupService signupService,
                        AuthRateLimiter rateLimiter,
                        SecurityProperties securityProperties,
                        AdminMfaService adminMfaService,
                        AuditService auditService,
                        AuthSessionService sessions) {
    this.authMgr = authMgr;
    this.jwt = jwt;
    this.signupService = signupService;
    this.rateLimiter = rateLimiter;
    this.securityProperties = securityProperties;
    this.adminMfaService = adminMfaService;
    this.auditService = auditService;
    this.sessions = sessions;
  }
  @GetMapping("/csrf")
  public Map<String, String> csrf(CsrfToken token) {
    return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
  }

  @GetMapping("/me")
  public ResponseEntity<MeResponse> me(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            // not logged in – return empty info
            return ResponseEntity.ok(new MeResponse(null, null, List.of()));
        }

        String username = auth.getName();
        List<String> roles = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority) // e.g. "ROLE_USER", "ROLE_ADMIN"
                .toList();

        if (auth.getPrincipal() instanceof User user) {
            return ResponseEntity.ok(new MeResponse(
                    user.getId(), username, roles, user.getEmail(), user.isEmailVerified()));
        }

        return ResponseEntity.ok(new MeResponse(null, username, roles));
    }
  @PostMapping("/signup")
    public ResponseEntity<?> signup(@Valid @RequestBody SignupRequest req,
                                    HttpServletRequest request) {
      rateLimiter.checkSignup(request.getRemoteAddr());
      boolean bearerMode = AuthSessions.bearerRequested(request);

    User u = signupService.signup(req);
    return issueResponse(u, bearerMode);
  }

  @PostMapping("/login")
  public ResponseEntity<?> login(@Valid @RequestBody LoginRequest req,
                                 HttpServletRequest request) {
    rateLimiter.checkLogin(request.getRemoteAddr(), req.username());
    boolean bearerMode = AuthSessions.bearerRequested(request);

    // Clear existing authentication before logging in new user
    SecurityContextHolder.clearContext();

    try {
      Authentication authentication = authMgr.authenticate(
          new UsernamePasswordAuthenticationToken(req.username(), req.password()));
      if (!(authentication.getPrincipal() instanceof User user)) {
        throw new AuthenticationServiceException("Authenticated account state unavailable");
      }
      if (isAdministrator(user)) {
        try {
          adminMfaService.requireEnabled(user);
          if (!adminMfaService.verify(user, req.mfaCode())) {
            throw new BadCredentialsException("Invalid MFA code");
          }
        } catch (AuthenticationException ex) {
          auditService.rejected(user.getId(), "ADMIN_LOGIN", "USER", user.getId().toString());
          throw ex;
        }
        auditService.success(user.getId(), "ADMIN_LOGIN", "USER", user.getId().toString());
      }
      rateLimiter.clearLoginFailures(req.username());
      return issueResponse(user, bearerMode);
    } catch (AuthenticationException ex) {
      rateLimiter.recordLoginFailure(req.username());
      throw ex;
    }
  }

  private boolean isAdministrator(User user) {
    return user.getAuthorities().stream()
        .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
  }

  @PostMapping("/logout")
  public ResponseEntity<?> logout(HttpServletRequest request,
                                  @AuthenticationPrincipal User principal) {
    try {
      String token = presentedToken(request);
      if (token != null) {
        JwtUtil.JwtClaims claims = jwt.parseAndValidate(token);
        if (principal != null && claims.userId().equals(principal.getId())
          && claims.sessionId() != null
            && sessions.isSessionValid(claims.sessionId(), claims.userId())) {
          sessions.revokeSession(claims.sessionId(), claims.userId());
        }
      }
    } catch (RuntimeException invalidCredential) {
      // Logout always clears the browser cookie, including for stale credentials.
    }
    ResponseCookie.ResponseCookieBuilder clearCookie = ResponseCookie.from(
            securityProperties.getCookieName(), "")
        .httpOnly(true)
        .secure(securityProperties.isCookieSecure())
        .sameSite(securityProperties.getCookieSameSite())
        .path("/")
        .maxAge(0);

    return ResponseEntity.ok()
      .header("Set-Cookie", clearCookie.build().toString())
      .build();
  }

  private ResponseEntity<?> issueResponse(User user, boolean bearerMode) {
    AuthSession session = sessions.createSession(user);
    String token = jwt.generate(user, session.getId(), session.getExpiresAt());
    return AuthSessions.respond(user, token, bearerMode, securityProperties,
        java.time.Duration.between(session.getCreatedAt(), session.getExpiresAt()));
  }

  private String presentedToken(HttpServletRequest request) {
    String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
    if (authorization != null) {
      String value = authorization.trim();
      if (!value.regionMatches(true, 0, "Bearer ", 0, 7)) {
        return null;
      }
      String token = value.substring(7).trim();
      return token.isEmpty() || token.chars().anyMatch(Character::isWhitespace) ? null : token;
    }
    Cookie[] cookies = request.getCookies();
    if (cookies != null) {
      for (Cookie cookie : cookies) {
        if (securityProperties.getCookieName().equals(cookie.getName())) {
          return cookie.getValue();
        }
      }
    }
    return null;
  }

}
