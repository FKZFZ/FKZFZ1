package com.fkzfz.wuhan.subscription;

import com.fkzfz.wuhan.common.ApiResponse;
import com.fkzfz.wuhan.common.UserContext;
import com.fkzfz.wuhan.subscription.SubscriptionDtos.SubscribeReq;
import com.fkzfz.wuhan.subscription.SubscriptionDtos.SubscriptionView;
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
@RequestMapping("/api/subscriptions")
public class SubscriptionController {
    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping
    public ApiResponse<List<SubscriptionView>> list() {
        return ApiResponse.ok(subscriptionService.list(UserContext.uid()));
    }

    @PostMapping
    public ApiResponse<SubscriptionView> subscribe(@Valid @RequestBody SubscribeReq req) {
        return ApiResponse.ok(subscriptionService.subscribe(UserContext.uid(), req));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> unsubscribe(@PathVariable long id) {
        subscriptionService.unsubscribe(UserContext.uid(), id);
        return ApiResponse.ok();
    }
}
