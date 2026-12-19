package com.fkzfz.wuhan.subscription;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.spot.Spot;
import com.fkzfz.wuhan.spot.SpotService;
import com.fkzfz.wuhan.subscription.SubscriptionDtos.SubscribeReq;
import com.fkzfz.wuhan.subscription.SubscriptionDtos.SubscriptionView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class SubscriptionService {
    private final UserSubscriptionMapper mapper;
    private final SpotService spotService;

    public SubscriptionService(UserSubscriptionMapper mapper, SpotService spotService) {
        this.mapper = mapper;
        this.spotService = spotService;
    }

    public List<SubscriptionView> list(long userId) {
        return mapper.selectList(new LambdaQueryWrapper<UserSubscription>()
                        .eq(UserSubscription::getUserId, userId)
                        .orderByAsc(UserSubscription::getId))
                .stream().map(this::toView).toList();
    }

    @Transactional
    public SubscriptionView subscribe(long userId, SubscribeReq req) {
        spotService.requireSpot(req.spotId());
        UserSubscription existing = mapper.selectOne(new LambdaQueryWrapper<UserSubscription>()
                .eq(UserSubscription::getUserId, userId)
                .eq(UserSubscription::getSpotId, req.spotId()));
        LocalDateTime now = LocalDateTime.now();
        if (existing != null) {
            existing.setCrowdThreshold(req.crowdThreshold());
            existing.setEnabled(1);
            existing.setUpdatedAt(now);
            mapper.updateById(existing);
            return toView(existing);
        }
        UserSubscription s = new UserSubscription();
        s.setUserId(userId);
        s.setSpotId(req.spotId());
        s.setCrowdThreshold(req.crowdThreshold());
        s.setEnabled(1);
        s.setCreatedAt(now);
        s.setUpdatedAt(now);
        mapper.insert(s);
        return toView(s);
    }

    @Transactional
    public void unsubscribe(long userId, long id) {
        UserSubscription s = mapper.selectById(id);
        if (s == null || !Long.valueOf(userId).equals(s.getUserId())) {
            throw BizException.notFound("订阅不存在或无权操作");
        }
        mapper.deleteById(id);
    }

    private SubscriptionView toView(UserSubscription s) {
        Spot spot = spotService.requireSpot(s.getSpotId());
        return new SubscriptionView(s.getId(), s.getSpotId(), spot.getName(), spot.getSeal(),
                s.getCrowdThreshold(), s.getEnabled() != null && s.getEnabled() == 1,
                s.getUpdatedAt() == null ? null : s.getUpdatedAt().toString());
    }
}
