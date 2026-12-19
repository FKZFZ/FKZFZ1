package com.fkzfz.wuhan.trip;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.spot.Spot;
import com.fkzfz.wuhan.spot.SpotService;
import com.fkzfz.wuhan.trip.TripDtos.TripCreateReq;
import com.fkzfz.wuhan.trip.TripDtos.TripItemReq;
import com.fkzfz.wuhan.trip.TripDtos.TripItemView;
import com.fkzfz.wuhan.trip.TripDtos.TripView;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
public class TripService {
    private final UserTripMapper tripMapper;
    private final TripItemMapper itemMapper;
    private final SpotService spotService;

    public TripService(UserTripMapper tripMapper, TripItemMapper itemMapper, SpotService spotService) {
        this.tripMapper = tripMapper;
        this.itemMapper = itemMapper;
        this.spotService = spotService;
    }

    @Transactional
    public TripView create(long userId, TripCreateReq req) {
        return createWithSource(userId, req, "MANUAL");
    }

    /** 供手动保存与 AI 草稿确认共用；事务由调用方（或本方法代理）保证。 */
    @Transactional
    public TripView createWithSource(long userId, TripCreateReq req, String source) {
        Spot spot = spotService.requireSpot(req.spotId());
        UserTrip trip = new UserTrip();
        trip.setUserId(userId);
        trip.setSpotId(spot.getSpotId());
        trip.setTitle(req.title().trim());
        trip.setPersona(blankToNull(req.persona()));
        trip.setPlanDate(req.planDate());
        trip.setSummary(blankToNull(req.summary()));
        trip.setStatus("SAVED");
        trip.setSource(source);
        trip.setDeleted(0);
        trip.setCreatedAt(LocalDateTime.now());
        trip.setUpdatedAt(LocalDateTime.now());
        tripMapper.insert(trip);

        List<TripItemReq> items = new ArrayList<>(req.items());
        items.sort(Comparator.comparing(TripItemReq::seq));
        for (TripItemReq r : items) {
            TripItem item = new TripItem();
            item.setTripId(trip.getId());
            item.setSeq(r.seq());
            item.setArriveTime(r.arriveTime());
            item.setTitle(r.title().trim());
            item.setStayMin(r.stayMin() == null ? 0 : r.stayMin());
            item.setQueueMin(r.queueMin() == null ? 0 : r.queueMin());
            item.setTip(blankToNull(r.tip()));
            itemMapper.insert(item);
        }
        return get(userId, trip.getId());
    }

    public List<TripView> list(long userId) {
        List<UserTrip> trips = tripMapper.selectList(new LambdaQueryWrapper<UserTrip>()
                .eq(UserTrip::getUserId, userId)
                .eq(UserTrip::getDeleted, 0)
                .orderByDesc(UserTrip::getCreatedAt)
                .orderByDesc(UserTrip::getId));
        return trips.stream().map(this::toView).toList();
    }

    public TripView get(long userId, long tripId) {
        UserTrip trip = tripMapper.selectById(tripId);
        if (trip == null || !Long.valueOf(userId).equals(trip.getUserId())
                || trip.getDeleted() == null || trip.getDeleted() != 0) {
            throw BizException.notFound("行程不存在或无权访问");
        }
        return toView(trip);
    }

    @Transactional
    public void delete(long userId, long tripId) {
        UserTrip trip = tripMapper.selectById(tripId);
        if (trip == null || !Long.valueOf(userId).equals(trip.getUserId())
                || trip.getDeleted() == null || trip.getDeleted() != 0) {
            throw BizException.notFound("行程不存在或无权访问");
        }
        trip.setDeleted(1);
        trip.setUpdatedAt(LocalDateTime.now());
        tripMapper.updateById(trip);
    }

    private TripView toView(UserTrip trip) {
        Spot spot = spotService.requireSpot(trip.getSpotId());
        List<TripItem> items = itemMapper.selectList(new LambdaQueryWrapper<TripItem>()
                .eq(TripItem::getTripId, trip.getId())
                .orderByAsc(TripItem::getSeq)
                .orderByAsc(TripItem::getId));
        List<TripItemView> itemViews = items.stream().map(TripItemView::of).toList();
        return new TripView(trip.getId(), trip.getSpotId(), spot.getName(), spot.getSeal(), trip.getTitle(),
                trip.getPersona(), trip.getPlanDate(), trip.getStatus(), trip.getSource(), trip.getSummary(),
                trip.getCreatedAt(), itemViews);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
