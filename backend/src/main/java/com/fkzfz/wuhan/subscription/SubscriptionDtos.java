package com.fkzfz.wuhan.subscription;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class SubscriptionDtos {
    private SubscriptionDtos() {
    }

    public record SubscribeReq(
            @NotBlank(message = "请选择景点") @Size(max = 32) String spotId,
            @NotNull(message = "请填写预警阈值") @Min(value = 10, message = "阈值范围 10-100")
            @Max(value = 100, message = "阈值范围 10-100") Integer crowdThreshold) {
    }

    public record SubscriptionView(
            Long id, String spotId, String spotName, String seal, Integer crowdThreshold,
            boolean enabled, String updatedAt) {
    }
}
