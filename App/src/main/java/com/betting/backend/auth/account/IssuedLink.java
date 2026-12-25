package com.betting.backend.auth.account;

/** The only place a raw token exists on the server; never log or persist it. */
public record IssuedLink(Long userId, String username, String email, String rawToken) {

    @Override
    public String toString() {
        return "IssuedLink[userId=" + userId + "]";
    }
}
