package com.fkzfz.wuhan.advisor;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fkzfz.wuhan.advisor.AdvisorDtos.ChatReq;
import com.fkzfz.wuhan.advisor.AdvisorDtos.ChatResp;
import com.fkzfz.wuhan.advisor.AdvisorDtos.ConfirmResp;
import com.fkzfz.wuhan.advisor.AdvisorDtos.DraftView;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.footprint.FootprintDtos.FootprintSummary;
import com.fkzfz.wuhan.footprint.FootprintService;
import com.fkzfz.wuhan.spot.Spot;
import com.fkzfz.wuhan.spot.SpotService;
import com.fkzfz.wuhan.spot.SpotSnapshot;
import com.fkzfz.wuhan.trip.TripDtos.TripCreateReq;
import com.fkzfz.wuhan.trip.TripDtos.TripItemReq;
import com.fkzfz.wuhan.trip.TripDtos.TripView;
import com.fkzfz.wuhan.trip.TripService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 时空向导（后端规则版 · M1）。
 * 只读问题直接读取 MySQL 中的景点 / 快照 / 个人数据作答；
 * 写操作（如生成行程）只产出 ai_draft(PENDING) 草稿，必须由用户确认后才真正写入 user_trip。
 */
@Service
public class AdvisorService {
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final AiConversationMapper conversationMapper;
    private final AiMessageMapper messageMapper;
    private final AiDraftMapper draftMapper;
    private final SpotService spotService;
    private final TripService tripService;
    private final FootprintService footprintService;
    private final ObjectMapper objectMapper;

    public AdvisorService(AiConversationMapper conversationMapper, AiMessageMapper messageMapper,
                          AiDraftMapper draftMapper, SpotService spotService, TripService tripService,
                          FootprintService footprintService, ObjectMapper objectMapper) {
        this.conversationMapper = conversationMapper;
        this.messageMapper = messageMapper;
        this.draftMapper = draftMapper;
        this.spotService = spotService;
        this.tripService = tripService;
        this.footprintService = footprintService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public ChatResp chat(long userId, ChatReq req) {
        String message = req.message().trim();
        AiConversation conv = resolveConversation(userId, req, message);
        String spotId = resolveSpotId(conv, req);
        Spot spot = spotService.requireSpot(spotId);

        LocalDateTime now = LocalDateTime.now();
        conv.setSpotId(spotId);
        conv.setUpdatedAt(now);
        conversationMapper.updateById(conv);

        saveMessage(conv.getId(), "user", message, null);

        String intent = classify(message);
        StringBuilder reply = new StringBuilder();
        DraftView draftView = null;

        switch (intent) {
            case "SPOT_INTRO" -> reply.append(introReply(spot));
            case "WEATHER" -> reply.append(weatherReply(spot, spotService.latestSnapshot(spotId)));
            case "CROWD" -> reply.append(crowdReply(spot, spotService.latestSnapshot(spotId)));
            case "RISK" -> reply.append(riskReply(spot, spotService.latestSnapshot(spotId)));
            case "DINING" -> reply.append("当前后端版本（M1）尚未接入餐饮排队数据表，无法给出数据库口径的餐饮建议。"
                    + "可前往「出行规划」页查看浏览器端的餐饮排队实况（该部分仍为本地仿真，未写入数据库）。");
            case "TRIP_PLAN" -> {
                AiDraft draft = buildTripDraft(userId, conv.getId(), spot);
                draftView = toDraftView(draft);
                reply.append("已为你在「").append(spot.getName()).append("」生成一份 ")
                        .append(draftView.payload() instanceof Map<?, ?> m && m.get("items") instanceof List<?> l ? l.size() : 0)
                        .append(" 个点位的行程草稿。\n草稿状态为 PENDING，尚未写入你的行程；"
                                + "点击下方「确认保存到我的行程」后才会落库，也可以取消。");
            }
            case "MY_TRIPS" -> reply.append(myTripsReply(userId));
            case "MY_FOOTPRINT" -> reply.append(myFootprintReply(userId));
            default -> reply.append("""
                    我是「时空向导」后端规则版（M1）。你可以问我：
                    · 景点介绍（如「黄鹤楼介绍一下，有什么好玩的？」）
                    · 天气快照 / 客流 / 风险
                    · 生成行程草稿（如「帮我安排黄鹤楼半日游」）
                    · 查看我的行程与足迹
                    写操作只会生成待确认草稿，确认后才会写入数据库。""");
        }

        String replyText = reply.toString();
        saveMessage(conv.getId(), "assistant", replyText, intent);
        return new ChatResp(conv.getId(), replyText, intent, draftView);
    }

    @Transactional
    public ConfirmResp confirmDraft(long userId, long draftId) {
        AiDraft draft = requireDraft(userId, draftId);
        if ("CONFIRMED".equals(draft.getStatus())) {
            TripView existing = tripService.get(userId, draft.getResultTripId());
            return new ConfirmResp(existing, toDraftView(draft));
        }
        if ("CANCELLED".equals(draft.getStatus())) {
            throw BizException.conflict("草稿已取消，请重新生成");
        }
        TripCreateReq req;
        try {
            req = objectMapper.readValue(draft.getPayloadJson(), TripCreateReq.class);
        } catch (Exception e) {
            throw new BizException(500, "草稿内容解析失败，请重新生成");
        }
        TripView trip = tripService.createWithSource(userId, req, "AI_DRAFT");
        LocalDateTime now = LocalDateTime.now();
        boolean updated = draftMapper.update(null, new LambdaUpdateWrapper<AiDraft>()
                .eq(AiDraft::getId, draftId)
                .eq(AiDraft::getUserId, userId)
                .eq(AiDraft::getStatus, "PENDING")
                .set(AiDraft::getStatus, "CONFIRMED")
                .set(AiDraft::getResultTripId, trip.id())
                .set(AiDraft::getDecidedAt, now)) > 0;
        if (!updated) {
            throw BizException.conflict("草稿状态已变化，请刷新后重试");
        }
        draft.setStatus("CONFIRMED");
        draft.setResultTripId(trip.id());
        draft.setDecidedAt(now);
        return new ConfirmResp(trip, toDraftView(draft));
    }

    @Transactional
    public DraftView cancelDraft(long userId, long draftId) {
        AiDraft draft = requireDraft(userId, draftId);
        if ("CANCELLED".equals(draft.getStatus())) {
            return toDraftView(draft);
        }
        if ("CONFIRMED".equals(draft.getStatus())) {
            throw BizException.conflict("草稿已确认保存，无法取消");
        }
        LocalDateTime now = LocalDateTime.now();
        draftMapper.update(null, new LambdaUpdateWrapper<AiDraft>()
                .eq(AiDraft::getId, draftId)
                .eq(AiDraft::getUserId, userId)
                .eq(AiDraft::getStatus, "PENDING")
                .set(AiDraft::getStatus, "CANCELLED")
                .set(AiDraft::getDecidedAt, now));
        draft.setStatus("CANCELLED");
        draft.setDecidedAt(now);
        return toDraftView(draft);
    }

    /* ---------------- 会话与消息 ---------------- */

    private AiConversation resolveConversation(long userId, ChatReq req, String message) {
        if (req.conversationId() != null) {
            AiConversation conv = conversationMapper.selectById(req.conversationId());
            if (conv == null || !Long.valueOf(userId).equals(conv.getUserId())) {
                throw BizException.notFound("会话不存在或无权访问");
            }
            return conv;
        }
        LocalDateTime now = LocalDateTime.now();
        AiConversation conv = new AiConversation();
        conv.setUserId(userId);
        conv.setTitle(message.length() > 24 ? message.substring(0, 24) : message);
        conv.setCreatedAt(now);
        conv.setUpdatedAt(now);
        conversationMapper.insert(conv);
        return conv;
    }

    private String resolveSpotId(AiConversation conv, ChatReq req) {
        if (req.spotId() != null && !req.spotId().isBlank()) {
            return req.spotId().trim();
        }
        if (conv.getSpotId() != null && !conv.getSpotId().isBlank()) {
            return conv.getSpotId();
        }
        List<Spot> spots = spotService.listSpots();
        if (spots.isEmpty()) {
            throw BizException.notFound("暂无景点数据，请先导入 seed.sql");
        }
        return spots.get(0).getSpotId();
    }

    private void saveMessage(long conversationId, String role, String content, String intent) {
        AiMessage m = new AiMessage();
        m.setConversationId(conversationId);
        m.setRole(role);
        m.setContent(content);
        m.setIntent(intent);
        m.setCreatedAt(LocalDateTime.now());
        messageMapper.insert(m);
    }

    /* ---------------- 意图识别（规则） ---------------- */

    static String classify(String message) {
        String m = message.replaceAll("\\s+", "");
        if (containsAny(m, "我的行程", "我保存", "保存的行程", "我的计划", "行程列表")) {
            return "MY_TRIPS";
        }
        if (containsAny(m, "足迹", "打卡", "印章", "去过哪", "去过哪些")) {
            return "MY_FOOTPRINT";
        }
        if (containsAny(m, "吃饭", "餐厅", "美食", "哪里吃", "吃点")) {
            return "DINING";
        }
        if (containsAny(m, "规划", "安排", "帮我排", "排个", "行程", "怎么玩", "路线", "半日", "一日游", "一日")) {
            return "TRIP_PLAN";
        }
        if (containsAny(m, "天气", "下雨", "带伞", "温度", "冷不冷", "热不热", "风大")) {
            return "WEATHER";
        }
        if (containsAny(m, "人多", "客流", "拥挤", "排队", "满载", "承载", "挤不挤")) {
            return "CROWD";
        }
        if (containsAny(m, "风险", "安全", "注意", "危险", "预警", "提醒")) {
            return "RISK";
        }
        if (containsAny(m, "介绍", "好玩", "项目", "门票", "开放", "特色", "是什么", "怎么样")) {
            return "SPOT_INTRO";
        }
        return "HELP";
    }

    private static boolean containsAny(String text, String... keys) {
        for (String k : keys) {
            if (text.contains(k)) {
                return true;
            }
        }
        return false;
    }

    /* ---------------- 回答生成 ---------------- */

    private String introReply(Spot spot) {
        StringBuilder sb = new StringBuilder();
        sb.append("【").append(spot.getName()).append("】");
        if (spot.getTagline() != null) {
            sb.append(spot.getTagline());
        }
        sb.append("\n");
        String intro = spot.getIntro() == null ? "" : spot.getIntro();
        sb.append(intro.length() > 130 ? intro.substring(0, 130) + "…" : intro).append("\n");
        sb.append("开放时间：").append(spot.getOpenText() == null ? "以景区公告为准" : spot.getOpenText())
                .append("；门票：").append(spot.getTicket() == null ? "以景区公告为准" : spot.getTicket()).append("。");
        List<String> names = highlightNames(spot);
        if (!names.isEmpty()) {
            sb.append("\n主要游玩项目：").append(String.join("、", names)).append("。");
        }
        sb.append("\n（来源：MySQL spot 表）");
        return sb.toString();
    }

    private String weatherReply(Spot spot, SpotSnapshot snap) {
        if (snap == null) {
            return "数据库中暂无「" + spot.getName() + "」的天气快照，暂无法给出建议。";
        }
        double temp = snap.getTempC().doubleValue();
        String advice = temp < 8 ? "气温偏低，注意保暖。" : temp < 16 ? "体感偏凉，建议加一件外套。" : "体感舒适。";
        if (snap.getWeather() != null && snap.getWeather().contains("雨")) {
            advice += "有降雨，记得带伞。";
        }
        return "【" + spot.getName() + " · 天气快照（演示种子数据，非实时天气）】\n"
                + "快照时间：" + snap.getTickTime().format(TIME_FMT) + "\n"
                + "天气：" + snap.getWeather() + " · 气温约 " + temp + "℃。\n" + advice
                + "\n（来源：MySQL spot_snapshot 表）";
    }

    private String crowdReply(Spot spot, SpotSnapshot snap) {
        if (snap == null) {
            return "数据库中暂无「" + spot.getName() + "」的客流快照。";
        }
        int pct = snap.getCapacity() == null || snap.getCapacity() == 0 ? 0
                : (int) Math.round(snap.getOccupancy() * 100.0 / snap.getCapacity());
        String advice = pct >= 85 ? "负载接近饱和，建议错峰前往。" : pct >= 70 ? "客流中等，建议避开主入口高峰时段。" : "当前时段适合游览。";
        return "【" + spot.getName() + " · 客流快照】\n"
                + "在园 " + snap.getOccupancy() + " 人 / 舒适承载 " + snap.getCapacity() + " 人（负载率 " + pct + "%），"
                + "当前状态：" + snap.getCrowdLevel() + "。"
                + (snap.getForecastPeak() == null ? "" : "预测峰值约 " + snap.getForecastPeak() + " 人。")
                + "\n" + advice
                + "\n（来源：MySQL spot_snapshot 表 · 快照时间 " + snap.getTickTime().format(TIME_FMT) + " · 演示种子数据）";
    }

    private String riskReply(Spot spot, SpotSnapshot snap) {
        if (snap == null) {
            return "数据库中暂无「" + spot.getName() + "」的风险快照。";
        }
        return "【" + spot.getName() + " · 风险快照】\n"
                + "风险等级：" + snap.getRiskLevel() + "。"
                + (snap.getRiskNote() == null ? "暂无额外风险提示。" : snap.getRiskNote())
                + "\n（来源：MySQL spot_snapshot 表 · 快照时间 " + snap.getTickTime().format(TIME_FMT) + " · 演示种子数据）";
    }

    private String myTripsReply(long userId) {
        List<TripView> trips = tripService.list(userId);
        if (trips.isEmpty()) {
            return "你还没有保存的行程。可以在「出行规划」页保存当前行程，或让我「帮你安排行程」生成草稿后确认保存。";
        }
        StringBuilder sb = new StringBuilder("你已保存 " + trips.size() + " 条行程（来自 MySQL user_trip 表）：\n");
        int n = Math.min(3, trips.size());
        for (int i = 0; i < n; i++) {
            TripView t = trips.get(i);
            sb.append(i + 1).append(". ").append(t.title()).append(" · ").append(t.spotName())
                    .append(" · ").append(t.items().size()).append(" 个点位")
                    .append("AI_DRAFT".equals(t.source()) ? "（顾问草稿确认）" : "").append("\n");
        }
        if (trips.size() > n) {
            sb.append("… 其余 ").append(trips.size() - n).append(" 条可在「个人中心」查看。");
        }
        return sb.toString().trim();
    }

    private String myFootprintReply(long userId) {
        FootprintSummary s = footprintService.summary(userId);
        List<String> visitedNames = new ArrayList<>();
        List<String> missingNames = new ArrayList<>();
        s.stamps().forEach(st -> {
            if (st.visitedAt() != null) {
                visitedNames.add(st.name());
            } else {
                missingNames.add(st.name());
            }
        });
        if (visitedNames.isEmpty()) {
            return "你还没有点亮足迹印章（0/" + s.total() + "）。当前景点可打卡：" + String.join("、", missingNames) + "。";
        }
        return "你已点亮 " + s.visited() + "/" + s.total() + " 枚足迹印章：" + String.join("、", visitedNames) + "。"
                + (missingNames.isEmpty() ? "六个景点已全部打卡！" : "还没去过：" + String.join("、", missingNames) + "。");
    }

    /* ---------------- 行程草稿 ---------------- */

    private AiDraft buildTripDraft(long userId, long conversationId, Spot spot) {
        List<String> names = highlightNames(spot);
        List<String> descs = highlightDescs(spot);
        List<TripItemReq> items = new ArrayList<>();
        int minute = 9 * 60; // 09:00 起
        int count = Math.min(3, Math.max(names.size(), 3));
        for (int i = 0; i < count; i++) {
            String title = i < names.size() ? names.get(i) : switch (i) {
                case 0 -> "入口集合 · 领取导览图";
                case 1 -> "核心区域游览";
                default -> "文创与休整 · 返程";
            };
            int stay = 45;
            int queue = 8 + i * 4;
            String tip = i < descs.size() ? descs.get(i)
                    : "建议提前 10 分钟到达，按现场指引有序游览";
            if (tip != null && tip.length() > 90) {
                tip = tip.substring(0, 90) + "…";
            }
            items.add(new TripItemReq(i + 1, hhmm(minute), title, stay, queue, tip));
            minute += stay + queue + 10;
        }
        TripCreateReq payload = new TripCreateReq(spot.getSpotId(),
                "AI 建议行程 · " + spot.getName(), "轻松游览", null,
                "由时空向导根据景点游玩项目生成（草稿确认后入库）", items);
        AiDraft d = new AiDraft();
        d.setUserId(userId);
        d.setConversationId(conversationId);
        d.setType("TRIP_PLAN");
        d.setSpotId(spot.getSpotId());
        try {
            d.setPayloadJson(objectMapper.writeValueAsString(payload));
        } catch (Exception e) {
            throw new BizException(500, "生成草稿失败");
        }
        d.setStatus("PENDING");
        d.setCreatedAt(LocalDateTime.now());
        draftMapper.insert(d);
        return d;
    }

    private static String hhmm(int minuteOfDay) {
        int m = ((minuteOfDay % 1440) + 1440) % 1440;
        return String.format("%02d:%02d", m / 60, m % 60);
    }

    private List<String> highlightNames(Spot spot) {
        return highlightField(spot, "name");
    }

    private List<String> highlightDescs(Spot spot) {
        return highlightField(spot, "desc");
    }

    @SuppressWarnings("unchecked")
    private List<String> highlightField(Spot spot, String field) {
        List<String> out = new ArrayList<>();
        if (spot.getHighlightsJson() == null || spot.getHighlightsJson().isBlank()) {
            return out;
        }
        try {
            List<Map<String, Object>> list = objectMapper.readValue(spot.getHighlightsJson(), List.class);
            for (Map<String, Object> h : list) {
                Object v = h.get(field);
                if (v != null && !String.valueOf(v).isBlank()) {
                    out.add(String.valueOf(v));
                }
            }
        } catch (Exception ignored) {
            // 种子数据格式异常时退化为通用点位
        }
        return out;
    }

    private AiDraft requireDraft(long userId, long draftId) {
        AiDraft draft = draftMapper.selectById(draftId);
        if (draft == null || !Long.valueOf(userId).equals(draft.getUserId())) {
            throw BizException.notFound("草稿不存在或无权操作");
        }
        return draft;
    }

    private DraftView toDraftView(AiDraft d) {
        Object payload = null;
        try {
            payload = objectMapper.readValue(d.getPayloadJson(), Object.class);
        } catch (Exception ignored) {
            payload = null;
        }
        return new DraftView(d.getId(), d.getType(), d.getSpotId(), d.getStatus(), payload,
                d.getResultTripId(), d.getCreatedAt() == null ? null : d.getCreatedAt().format(TIME_FMT));
    }
}
