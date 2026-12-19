package com.fkzfz.wuhan.trip;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class TripDtos {
    private TripDtos() {
    }

    public record TripItemReq(
            @NotNull(message = "点位序号不能为空") @Min(1) @Max(30) Integer seq,
            @NotBlank(message = "到达时间不能为空")
            @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$", message = "到达时间格式需为 HH:mm") String arriveTime,
            @NotBlank(message = "点位名称不能为空") @Size(max = 100) String title,
            @Min(0) @Max(600) Integer stayMin,
            @Min(0) @Max(600) Integer queueMin,
            @Size(max = 255) String tip) {
    }

    public record TripCreateReq(
            @NotBlank(message = "请选择景点") @Size(max = 32) String spotId,
            @NotBlank(message = "请填写行程标题") @Size(max = 100) String title,
            @Size(max = 24) String persona,
            LocalDate planDate,
            @Size(max = 255) String summary,
            @NotEmpty(message = "行程至少包含一个点位") @Size(max = 20)
            @Valid List<TripItemReq> items) {
    }

    public record TripItemView(
            Long id, Integer seq, String arriveTime, String title, Integer stayMin, Integer queueMin, String tip) {
        public static TripItemView of(TripItem i) {
            return new TripItemView(i.getId(), i.getSeq(), i.getArriveTime(), i.getTitle(),
                    i.getStayMin(), i.getQueueMin(), i.getTip());
        }
    }

    public record TripView(
            Long id, String spotId, String spotName, String seal, String title, String persona,
            LocalDate planDate, String status, String source, String summary,
            LocalDateTime createdAt, List<TripItemView> items) {
    }
}
