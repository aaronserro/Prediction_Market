package com.betting.backend.news;

import java.io.Serial;
import java.io.Serializable;

public record SourceDTO(
    String name
) implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;
}
