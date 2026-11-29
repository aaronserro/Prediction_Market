// com.betting.backend.auth.dto.AuthResponse.java
package com.betting.backend.auth.dto;

import java.time.Duration;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthResponse(
	String username,
	String tokenType,
	String accessToken,
	Long expiresIn
) {
	public AuthResponse(String username) {
		this(username, null, null, null);
	}

	public static AuthResponse bearer(String username, String token, Duration lifetime) {
		return new AuthResponse(username, "Bearer", token, lifetime.toSeconds());
	}
}