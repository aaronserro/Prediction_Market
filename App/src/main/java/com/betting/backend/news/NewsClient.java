package com.betting.backend.news;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Component
public class NewsClient {

    private static final Logger log = LoggerFactory.getLogger(NewsClient.class);
    private static final String API_KEY_HEADER = "X-Api-Key";

    private final RestClient restClient;
    private final String apiKey;

    public NewsClient(RestClient.Builder builder, @Value("${news.api.key:}") String apiKey) {
        this.restClient = builder.baseUrl("https://newsapi.org/v2").build();
        this.apiKey = apiKey != null ? apiKey.trim() : "";
    }

    public NewsResponseDTO fetchFromExternalApi(String category) {
        if (apiKey.isBlank()) {
            log.error("News upstream is not configured");
            throw new NewsUpstreamUnavailableException();
        }

        try {
            NewsResponseDTO response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/top-headlines")
                            .queryParam("category", category)
                            .queryParam("country", "us")
                            .build())
                    .header(API_KEY_HEADER, apiKey)
                    .header(HttpHeaders.ACCEPT, "application/json")
                    .retrieve()
                    .body(NewsResponseDTO.class);
            if (response == null || !"ok".equals(response.status()) || response.articles() == null) {
                log.warn("News upstream returned an invalid response");
                throw new NewsUpstreamUnavailableException();
            }
            return response;
        } catch (RestClientResponseException ex) {
            log.warn("News upstream returned HTTP status {}", ex.getStatusCode().value());
            throw new NewsUpstreamUnavailableException();
        } catch (RestClientException ex) {
            log.warn("News upstream request failed with {}", ex.getClass().getSimpleName());
            throw new NewsUpstreamUnavailableException();
        }
    }
}