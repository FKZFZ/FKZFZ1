package com.fkzfz.wuhan.trip;

import com.fkzfz.wuhan.common.ApiResponse;
import com.fkzfz.wuhan.common.UserContext;
import com.fkzfz.wuhan.trip.TripDtos.TripCreateReq;
import com.fkzfz.wuhan.trip.TripDtos.TripView;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/trips")
public class TripController {
    private final TripService tripService;

    public TripController(TripService tripService) {
        this.tripService = tripService;
    }

    @GetMapping
    public ApiResponse<List<TripView>> list() {
        return ApiResponse.ok(tripService.list(UserContext.uid()));
    }

    @PostMapping
    public ApiResponse<TripView> create(@Valid @RequestBody TripCreateReq req) {
        return ApiResponse.ok(tripService.create(UserContext.uid(), req));
    }

    @GetMapping("/{id}")
    public ApiResponse<TripView> get(@PathVariable long id) {
        return ApiResponse.ok(tripService.get(UserContext.uid(), id));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable long id) {
        tripService.delete(UserContext.uid(), id);
        return ApiResponse.ok();
    }
}
