package com.betting.backend.markets.dto;

import java.util.UUID;

public class OutcomeResponse {

    private UUID id;
    private String label;
    private int totalOutstanding;

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public int getTotalOutstanding() {
        return totalOutstanding;
    }

    public void setTotalOutstanding(int totalOutstanding) {
        this.totalOutstanding = totalOutstanding;
    }
}
