package com.fkzfz.wuhan.spot;

import com.fkzfz.wuhan.common.ApiResponse;
import com.fkzfz.wuhan.spot.SpotDtos.SpotView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/spots")
public class SpotController {
    private final SpotService spotService;

    public SpotController(SpotService spotService) {
        this.spotService = spotService;
    }

    @GetMapping
    public ApiResponse<List<SpotView>> list() {
        return ApiResponse.ok(spotService.list());
    }

    @GetMapping("/{spotId}")
    public ApiResponse<SpotView> get(@PathVariable String spotId) {
        return ApiResponse.ok(spotService.get(spotId));
    }
}
