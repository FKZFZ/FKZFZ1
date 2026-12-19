package com.fkzfz.wuhan.advisor;

import com.fkzfz.wuhan.trip.TripDtos.TripView;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AdvisorDtos {
    private AdvisorDtos() {
    }

    public record ChatReq(
            @NotBlank(message = "请输入问题")
            @Size(max = 500, message = "问题最多 500 字") String message,
            @Size(max = 32) String spotId,
            Long conversationId) {
    }

    public record DraftView(
            Long id, String type, String spotId, String status, Object payload,
            Long resultTripId, String createdAt) {
    }

    public record ChatResp(
            Long conversationId, String reply, String intent, DraftView draft) {
    }

    public record ConfirmResp(TripView trip, DraftView draft) {
    }
}
