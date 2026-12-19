package com.fkzfz.wuhan.footprint;

import com.fkzfz.wuhan.common.ApiResponse;
import com.fkzfz.wuhan.common.UserContext;
import com.fkzfz.wuhan.footprint.FootprintDtos.CheckinReq;
import com.fkzfz.wuhan.footprint.FootprintDtos.CheckinResp;
import com.fkzfz.wuhan.footprint.FootprintDtos.FootprintSummary;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/footprints")
public class FootprintController {
    private final FootprintService footprintService;

    public FootprintController(FootprintService footprintService) {
        this.footprintService = footprintService;
    }

    @GetMapping
    public ApiResponse<FootprintSummary> summary() {
        return ApiResponse.ok(footprintService.summary(UserContext.uid()));
    }

    @PostMapping
    public ApiResponse<CheckinResp> checkin(@Valid @RequestBody CheckinReq req) {
        return ApiResponse.ok(footprintService.checkin(UserContext.uid(), req));
    }
}
