package com.fkzfz.wuhan.advisor;

import com.fkzfz.wuhan.advisor.AdvisorDtos.ChatReq;
import com.fkzfz.wuhan.advisor.AdvisorDtos.ChatResp;
import com.fkzfz.wuhan.advisor.AdvisorDtos.ConfirmResp;
import com.fkzfz.wuhan.advisor.AdvisorDtos.DraftView;
import com.fkzfz.wuhan.common.ApiResponse;
import com.fkzfz.wuhan.common.UserContext;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/advisor")
public class AdvisorController {
    private final AdvisorService advisorService;

    public AdvisorController(AdvisorService advisorService) {
        this.advisorService = advisorService;
    }

    @PostMapping("/chat")
    public ApiResponse<ChatResp> chat(@Valid @RequestBody ChatReq req) {
        return ApiResponse.ok(advisorService.chat(UserContext.uid(), req));
    }

    @PostMapping("/drafts/{id}/confirm")
    public ApiResponse<ConfirmResp> confirm(@PathVariable long id) {
        return ApiResponse.ok(advisorService.confirmDraft(UserContext.uid(), id));
    }

    @PostMapping("/drafts/{id}/cancel")
    public ApiResponse<DraftView> cancel(@PathVariable long id) {
        return ApiResponse.ok(advisorService.cancelDraft(UserContext.uid(), id));
    }
}
