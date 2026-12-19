package com.fkzfz.wuhan.footprint;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

public final class FootprintDtos {
    private FootprintDtos() {
    }

    public record StampView(String spotId, String name, String seal, String note,
                            LocalDateTime visitedAt, String stampCode) {
    }

    public record FootprintSummary(int visited, int total, List<StampView> stamps) {
    }

    public record CheckinReq(
            @NotBlank(message = "请指定景点") @Size(max = 32) String spotId,
            @Size(max = 200, message = "留言最多 200 字") String note) {
    }

    public record CheckinResp(boolean existed, int visited, int total, StampView stamp) {
    }
}
