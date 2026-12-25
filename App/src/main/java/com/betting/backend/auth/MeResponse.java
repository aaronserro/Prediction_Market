package com.betting.backend.auth;

import java.util.List;

public class MeResponse {
    private Long userId;
    private String username;
    private List<String> roles;
    private String email;
    private boolean emailVerified;

    public MeResponse(Long userId, String username, List<String> roles) {
        this.userId = userId;
        this.username = username;
        this.roles = roles;
    }

    public MeResponse(Long userId, String username, List<String> roles,
                      String email, boolean emailVerified) {
        this(userId, username, roles);
        this.email = email;
        this.emailVerified = emailVerified;
    }

    public Long getUserId() { return userId; }
    public String getUsername() { return username; }
    public List<String> getRoles() { return roles; }
    public String getEmail() { return email; }
    public boolean isEmailVerified() { return emailVerified; }
}
