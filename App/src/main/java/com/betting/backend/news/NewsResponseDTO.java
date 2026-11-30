package com.betting.backend.news;

import java.io.Serial;
import java.io.Serializable;
import java.util.List;

// The top-level wrapper
public record NewsResponseDTO(
    String status,
    int totalResults,
    List<ArticleDTO> articles
) implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;
}