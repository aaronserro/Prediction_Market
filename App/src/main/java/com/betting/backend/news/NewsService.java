package com.betting.backend.news;

import org.springframework.stereotype.Service;

import org.springframework.cache.annotation.Cacheable;

@Service
public class NewsService {
    private final NewsClient newsClient;

    public NewsService(NewsClient newsClient) {
        this.newsClient = newsClient;
    }

    @Cacheable(value = "newsCacheV2", key = "#category",
            unless = "#result == null || #result.status() != 'ok'")
    public NewsResponseDTO getTopHeadlines(NewsCategory category) {
        String apiCategory = mapCategory(category);
        return newsClient.fetchFromExternalApi(apiCategory);
    }

    private String mapCategory(NewsCategory category) {
        return switch (category) {
            case FINANCE -> "business";
            case TECHNOLOGY -> "technology";
            case SPORTS -> "sports";
            case POLITICS -> "politics";
            default -> "general";
        };
    }

}
