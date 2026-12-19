package com.fkzfz.wuhan.spot;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.spot.SpotDtos.SnapshotView;
import com.fkzfz.wuhan.spot.SpotDtos.SpotView;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class SpotService {
    private final SpotMapper spotMapper;
    private final SpotSnapshotMapper snapshotMapper;
    private final ObjectMapper objectMapper;

    public SpotService(SpotMapper spotMapper, SpotSnapshotMapper snapshotMapper, ObjectMapper objectMapper) {
        this.spotMapper = spotMapper;
        this.snapshotMapper = snapshotMapper;
        this.objectMapper = objectMapper;
    }

    public List<SpotView> list() {
        return spotMapper.selectList(new LambdaQueryWrapper<Spot>().orderByAsc(Spot::getSortOrder))
                .stream()
                .map(this::toView)
                .toList();
    }

    public SpotView get(String spotId) {
        return toView(requireSpot(spotId));
    }

    public Spot requireSpot(String spotId) {
        Spot s = spotMapper.selectById(spotId);
        if (s == null) {
            throw BizException.notFound("景点不存在：" + spotId);
        }
        return s;
    }

    /** 供其他模块直接读取景点列表（不带快照，按 sort_order 排序）。 */
    public List<Spot> listSpots() {
        return spotMapper.selectList(new LambdaQueryWrapper<Spot>().orderByAsc(Spot::getSortOrder));
    }

    public SpotSnapshot latestSnapshot(String spotId) {
        return snapshotMapper.selectOne(new LambdaQueryWrapper<SpotSnapshot>()
                .eq(SpotSnapshot::getSpotId, spotId)
                .orderByDesc(SpotSnapshot::getTickTime)
                .last("LIMIT 1"));
    }

    private SpotView toView(Spot s) {
        Object highlights = null;
        if (s.getHighlightsJson() != null && !s.getHighlightsJson().isBlank()) {
            try {
                highlights = objectMapper.readValue(s.getHighlightsJson(), Object.class);
            } catch (Exception ignored) {
                highlights = null;
            }
        }
        SpotSnapshot snap = latestSnapshot(s.getSpotId());
        return new SpotView(s.getSpotId(), s.getName(), s.getSeal(), s.getEn(), s.getDistrict(),
                s.getTheme(), s.getThemeName(), s.getAdcode(), s.getLat(), s.getLng(), s.getTagline(),
                s.getTicket(), s.getOpenText(), s.getArea(), s.getIntro(), highlights, SnapshotView.of(snap));
    }
}
