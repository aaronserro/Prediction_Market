package com.betting.backend.news;

public class NewsUpstreamUnavailableException extends RuntimeException {

    public NewsUpstreamUnavailableException() {
        super("News is temporarily unavailable");
    }
}