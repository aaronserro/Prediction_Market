package com.betting.backend.config;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

public final class ApiErrorBodyFactory {

    private ApiErrorBodyFactory() {
    }

    public static Map<String, Object> create(HttpStatusCode status, String message, String code) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("timestamp", Instant.now());
        body.put("status", status.value());
        HttpStatus resolved = HttpStatus.resolve(status.value());
        body.put("error", resolved != null ? resolved.getReasonPhrase() : "Error");
        body.put("message", message != null ? message : "Request failed");
        if (code != null) {
            body.put("code", code);
        }
        return body;
    }
}