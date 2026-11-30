package com.betting.backend.news;

import java.io.Serial;
import java.io.Serializable;

public record ArticleDTO(
    String title,
    String description,
    String url,
    String urlToImage,
    String publishedAt,
    SourceDTO source
) implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;
}
