// src/main/java/com/betting/backend/config/SecurityConfig.java
package com.betting.backend.config;

import com.betting.backend.auth.AuthController;
import com.betting.backend.auth.JwtUtil;
import com.betting.backend.auth.session.AuthSessionService;
import com.betting.backend.user.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.session.NullAuthenticatedSessionStrategy;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

import com.fasterxml.jackson.databind.ObjectMapper;

@Configuration
public class SecurityConfig {

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  @Bean
  UserDetailsService userDetailsService(UserRepository repo) {
    return username -> repo.findByUsernameIgnoreCase(username.trim())
      .map(u -> (UserDetails) u) // User now implements UserDetails
      .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));
  }

  @Bean
  AuthenticationManager authenticationManager(AuthenticationConfiguration cfg) throws Exception {
    return cfg.getAuthenticationManager();
  }

  @Bean
  JsonSecurityErrorHandler jsonSecurityErrorHandler(ObjectMapper objectMapper) {
    return new JsonSecurityErrorHandler(objectMapper);
  }

  @Bean
  SecurityFilterChain filterChain(HttpSecurity http,
                                  JwtUtil jwtUtil,
                                  AuthSessionService sessions,
                                  UserRepository users,
                                  SecurityProperties properties,
                                  CorsConfigurationSource corsConfigurationSource,
                                  JsonSecurityErrorHandler securityErrorHandler) throws Exception {
    CookieCsrfTokenRepository csrfRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
    csrfRepository.setCookiePath("/");
    csrfRepository.setCookieCustomizer(cookie -> cookie
        .secure(properties.isCookieSecure())
        .sameSite(properties.getCookieSameSite()));

    RequestMatcher mobileAuth = request ->
      HttpMethod.POST.matches(request.getMethod())
        && Set.of("/auth/login", "/auth/signup", "/auth/forgot-password").contains(request.getRequestURI())
        && AuthController.BEARER_AUTH_MODE.equalsIgnoreCase(
          request.getHeader(AuthController.AUTH_MODE_HEADER));
    RequestMatcher bearerRequest = request ->
      hasBearerScheme(request.getHeader(HttpHeaders.AUTHORIZATION));

    http
      .csrf(csrf -> csrf
      .csrfTokenRepository(csrfRepository)
      .sessionAuthenticationStrategy(new NullAuthenticatedSessionStrategy())
      .ignoringRequestMatchers(mobileAuth, bearerRequest))
      .cors(cors -> cors.configurationSource(corsConfigurationSource))
      .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
      .authorizeHttpRequests(auth -> auth
        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
        .requestMatchers(HttpMethod.POST, "/auth/signup", "/auth/login", "/auth/logout",
            "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email").permitAll()
        .requestMatchers(HttpMethod.GET, "/auth/me", "/auth/csrf").permitAll()

        // Admin endpoints (must come before other /api/v1/** rules)
        .requestMatchers("/api/v1/admin/**").hasAuthority("ROLE_ADMIN")

        // Admin-only user management endpoints
        .requestMatchers("/api/v1/users", "/api/v1/users/*").hasAuthority("ROLE_ADMIN")

        // Public market GET endpoints - anyone can view markets
        .requestMatchers(HttpMethod.GET, "/api/v1/markets/**").permitAll()
        .requestMatchers(HttpMethod.GET, "/api/v1/news/**").permitAll()

        // Minting funds directly is admin-only; users go through fund requests.
        // Other wallet endpoints require login + ownership (checked in WalletController).
        .requestMatchers(HttpMethod.POST, "/api/v1/users/*/wallet/deposit").hasAuthority("ROLE_ADMIN")

        // Authenticated endpoints - must be logged in
        .requestMatchers(HttpMethod.POST, "/api/v1/trades/**").authenticated()
        .requestMatchers(HttpMethod.GET, "/api/v1/trades/**").authenticated()

        // Everything else requires auth
        .anyRequest().authenticated()
      )
      .headers(headers -> headers
        .contentSecurityPolicy(csp -> csp.policyDirectives(
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"))
        .frameOptions(frame -> frame.deny())
        .referrerPolicy(referrer -> referrer.policy(
            ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
        .httpStrictTransportSecurity(hsts -> hsts
            .includeSubDomains(true)
            .preload(true)
            .maxAgeInSeconds(31536000)))
          .exceptionHandling(exceptions -> exceptions
            .authenticationEntryPoint(securityErrorHandler)
            .accessDeniedHandler(securityErrorHandler))
      .formLogin(form -> form.disable())
        .addFilterBefore(new JwtAuthenticationFilter(
          jwtUtil, users, sessions, properties.getCookieName()), UsernamePasswordAuthenticationFilter.class);

    return http.build();
  }

  private static boolean hasBearerScheme(String authorization) {
    if (authorization == null) {
      return false;
    }
    String value = authorization.trim();
    return value.equalsIgnoreCase("Bearer")
        || (value.length() > 6
            && value.regionMatches(true, 0, "Bearer", 0, 6)
            && Character.isWhitespace(value.charAt(6)));
  }

  // --- Reads JWT from Authorization Bearer or HTTP-only cookie ---
  static class JwtAuthenticationFilter extends OncePerRequestFilter {
    enum TokenTransport { BEARER, COOKIE }

    record ResolvedToken(String value, TokenTransport transport) {}

    private final JwtUtil jwt;
    private final UserRepository users;
    private final AuthSessionService sessions;
    private final String authCookie;

    JwtAuthenticationFilter(JwtUtil jwt, UserRepository users,
                            AuthSessionService sessions, String authCookie) {
      this.jwt = jwt;
      this.users = users;
      this.sessions = sessions;
      this.authCookie = authCookie;
    }

    private ResolvedToken resolveToken(HttpServletRequest request) {
      String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
      if (authorization != null) {
        String value = authorization.trim();
        if (!hasBearerScheme(value)) {
          throw new IllegalArgumentException("Unsupported Authorization scheme");
        }

        String[] parts = value.split("\\s+");
        if (parts.length != 2 || parts[1].isBlank()) {
          throw new IllegalArgumentException("Invalid Bearer credential");
        }
        return new ResolvedToken(parts[1], TokenTransport.BEARER);
      }

      Cookie[] cookies = request.getCookies();
      if (cookies != null) {
        for (Cookie cookie : cookies) {
          if (authCookie.equals(cookie.getName())) {
            return new ResolvedToken(cookie.getValue(), TokenTransport.COOKIE);
          }
        }
      }
      return null;
    }

    private UserDetails authenticate(ResolvedToken resolved) {
      JwtUtil.JwtClaims claims = jwt.parseAndValidate(resolved.value());
      if (!sessions.isSessionValid(claims.sessionId(), claims.userId())) {
        throw new UsernameNotFoundException("Authentication session is missing or expired");
      }
      return users.findByIdAndAccountEnabledTrue(claims.userId())
          .filter(candidate -> candidate.getTokenVersion() == claims.tokenVersion())
          .orElseThrow(() -> new UsernameNotFoundException("User not found or token revoked"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
        throws ServletException, IOException {
      boolean authorizationPresent = req.getHeader(HttpHeaders.AUTHORIZATION) != null;
      try {
        ResolvedToken resolved = resolveToken(req);
        if (resolved != null && SecurityContextHolder.getContext().getAuthentication() == null) {
          UserDetails user = authenticate(resolved);
          var auth = new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities());
          SecurityContextHolder.getContext().setAuthentication(auth);
        }
      } catch (Exception invalidToken) {
        if (authorizationPresent) {
          SecurityContextHolder.clearContext();
          res.setStatus(HttpStatus.UNAUTHORIZED.value());
          res.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer error=\"invalid_token\"");
          res.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
          return;
        }
        // Invalid/expired cookie: continue anonymously for public endpoints.
      }

      chain.doFilter(req, res);
    }
  }
}
