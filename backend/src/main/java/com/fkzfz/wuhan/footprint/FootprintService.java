package com.fkzfz.wuhan.footprint;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.footprint.FootprintDtos.CheckinReq;
import com.fkzfz.wuhan.footprint.FootprintDtos.CheckinResp;
import com.fkzfz.wuhan.footprint.FootprintDtos.FootprintSummary;
import com.fkzfz.wuhan.footprint.FootprintDtos.StampView;
import com.fkzfz.wuhan.spot.Spot;
import com.fkzfz.wuhan.spot.SpotService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class FootprintService {
    private final UserFootprintMapper footprintMapper;
    private final SpotService spotService;

    public FootprintService(UserFootprintMapper footprintMapper, SpotService spotService) {
        this.footprintMapper = footprintMapper;
        this.spotService = spotService;
    }

    public FootprintSummary summary(long userId) {
        List<Spot> spots = spotService.listSpots();
        List<UserFootprint> mine = footprintMapper.selectList(new LambdaQueryWrapper<UserFootprint>()
                .eq(UserFootprint::getUserId, userId));
        Map<String, UserFootprint> bySpot = new HashMap<>();
        for (UserFootprint f : mine) {
            bySpot.put(f.getSpotId(), f);
        }
        List<StampView> stamps = new ArrayList<>();
        for (Spot s : spots) {
            UserFootprint f = bySpot.get(s.getSpotId());
            stamps.add(new StampView(s.getSpotId(), s.getName(), s.getSeal(),
                    f == null ? null : f.getNote(),
                    f == null ? null : f.getVisitedAt(),
                    f == null ? null : f.getStampCode()));
        }
        return new FootprintSummary(mine.size(), spots.size(), stamps);
    }

    public CheckinResp checkin(long userId, CheckinReq req) {
        Spot spot = spotService.requireSpot(req.spotId());
        String note = req.note() == null || req.note().isBlank() ? null : req.note().trim();
        UserFootprint existing = find(userId, spot.getSpotId());
        boolean existed = existing != null;
        if (!existed) {
            UserFootprint f = new UserFootprint();
            f.setUserId(userId);
            f.setSpotId(spot.getSpotId());
            f.setNote(note);
            f.setVisitedAt(LocalDateTime.now());
            f.setStampCode("WH-" + spot.getSpotId().toUpperCase() + "-" + Long.toString(userId, 36).toUpperCase());
            try {
                footprintMapper.insert(f);
                existing = f;
            } catch (DuplicateKeyException e) {
                // 并发重复打卡：按幂等处理，返回已存在的印章
                existing = find(userId, spot.getSpotId());
                existed = true;
            }
        }
        if (existing == null) {
            throw BizException.badRequest("打卡失败，请重试");
        }
        StampView stamp = new StampView(spot.getSpotId(), spot.getName(), spot.getSeal(),
                existing.getNote(), existing.getVisitedAt(), existing.getStampCode());
        return new CheckinResp(existed, summary(userId).visited(), spotService.listSpots().size(), stamp);
    }

    private UserFootprint find(long userId, String spotId) {
        return footprintMapper.selectOne(new LambdaQueryWrapper<UserFootprint>()
                .eq(UserFootprint::getUserId, userId)
                .eq(UserFootprint::getSpotId, spotId));
    }
}
