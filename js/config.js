/* ============================================================
 * config.js — 引擎通用配置（由当前选中景点动态构建 AF.CFG）
 * ------------------------------------------------------------
 * 数据源是 js/spots.js（需先加载）。AF.buildCfg(spotId) 会把景点的
 * sim 配置展开为引擎所需的完整 CFG（补全画像偏好、餐饮索引、风险阈值等）。
 * 分区坐标仍是景区平面图归一化画布坐标（720 x 480），非经纬度；
 * 经纬度只用于高德地图定位展示。
 * ============================================================ */
window.AF = window.AF || {};

/* ---------- 画像模板：不同人群的通用性格 ----------
 * dwellMod 停留时长系数，rainSens 雨天敏感度（户外项目回避程度）
 * tagPref 按分区 tags 加权偏好；kindPref 按分区类型兜底；base 为基础分
 */
AF.PERSONA_BASE = [
  { id: 'family', name: '亲子家庭', share: 0.22, color: '#378ADD', dwellMod: 1.25, rainSens: 0.9,
    tagPref: { kids: 1.0, food: 0.8, nature: 0.6, photo: 0.45, landmark: 0.5, culture: 0.45, quiet: 0.35 },
    kindPref: { gate: 0.2, service: 0.5, spot: 0.5, artery: 0.35, trail: 0.15 } },
  { id: 'youth', name: '青年情侣', share: 0.38, color: '#D4537E', dwellMod: 1.0, rainSens: 0.35,
    tagPref: { photo: 1.0, landmark: 0.9, nature: 0.7, food: 0.7, quiet: 0.6, culture: 0.5, kids: 0.3 },
    kindPref: { gate: 0.2, service: 0.45, spot: 0.7, artery: 0.4, trail: 0.6 } },
  { id: 'senior', name: '银发游客', share: 0.2, color: '#1D9E75', dwellMod: 1.15, rainSens: 1.0,
    tagPref: { culture: 0.9, quiet: 0.85, landmark: 0.7, food: 0.6, nature: 0.55, photo: 0.5, kids: 0.2 },
    kindPref: { gate: 0.25, service: 0.55, spot: 0.6, artery: 0.4, trail: 0.15 } },
  { id: 'group', name: '团队游客', share: 0.2, color: '#BA7517', dwellMod: 0.8, rainSens: 0.6,
    tagPref: { landmark: 1.0, food: 0.7, culture: 0.75, photo: 0.7, nature: 0.5, quiet: 0.35, kids: 0.25 },
    kindPref: { gate: 0.25, service: 0.6, spot: 0.55, artery: 0.45, trail: 0.2 } }
];

/* 由 tag/kind/pop 生成一个画像对某分区的偏好权重 0~1 */
AF.prefOf = function (persona, zone) {
  let v = 0.1;
  (zone.tags || []).forEach(t => {
    if (persona.tagPref[t] !== undefined) v = Math.max(v, persona.tagPref[t]);
  });
  if (v <= 0.1 && persona.kindPref[zone.kind] !== undefined) v = persona.kindPref[zone.kind];
  /* pop（热度/核心度）作为轻微加权：热门核心点更受各类人群关注 */
  v = v * (0.65 + 0.35 * (zone.pop === undefined ? 0.5 : zone.pop));
  return Math.min(1, Math.max(0.05, v));
};

/* ---------- 数据源健康度（多源融合入参，全景点通用） ---------- */
AF.SOURCES = [
  { id: 'heat', name: '客流热力', unit: '人/tick', freq: '1 min', latency: 45, trust: 0.92 },
  { id: 'weather', name: '小时天气', unit: 'mm/h', freq: '60 min', latency: 600, trust: 0.88 },
  { id: 'road', name: '道路交通态势', unit: '饱和度', freq: '2 min', latency: 120, trust: 0.85 },
  { id: 'dining', name: '餐饮排队状态', unit: '人', freq: '3 min', latency: 180, trust: 0.90 },
  { id: 'profile', name: '游客行为画像', unit: '占比', freq: '15 min', latency: 900, trust: 0.78 },
  { id: 'gate', name: '闸机计数', unit: '人次', freq: '1 min', latency: 30, trust: 0.97 }
];

/* ---------- 风险分级阈值（全景点通用，按 loadRatio = 人数/舒适容量） ---------- */
AF.RISK_LEVELS = [
  { key: 'green', name: '舒适', max: 0.70, color: '#1D9E75' },
  { key: 'yellow', name: '关注', max: 0.90, color: '#C99A00' },
  { key: 'orange', name: '预警', max: 1.10, color: '#D85A30' },
  { key: 'red', name: '管控', max: 99, color: '#A32D2D' }
];

/* ============================================================
 * buildCfg(spotId) — 把景点数据展开为引擎可用的完整 CFG
 * ============================================================ */
AF.buildCfg = function (spotId) {
  const spot = AF.spotById(spotId);
  const sim = spot.sim;

  /* 分区：补全坐标与默认值 */
  const zones = sim.zones.map(z => ({
    id: z.id, name: z.name, x: z.x, y: z.y,
    cap: z.cap, hard: z.hard, kind: z.kind,
    outdoor: z.outdoor !== false, indoor: !!z.indoor,
    dwell: z.dwell, r: z.r, desc: z.desc,
    tags: z.tags || [], pop: z.pop === undefined ? 0.5 : z.pop
  }));

  /* 画像：按 tag/kind 自动生成偏好 */
  const personas = AF.PERSONA_BASE.map(p => {
    const prefs = {};
    zones.forEach(z => { prefs[z.id] = AF.prefOf(p, z); });
    return { id: p.id, name: p.name, share: p.share, color: p.color, dwellMod: p.dwellMod, rainSens: p.rainSens, prefs };
  });

  const cfg = {
    /* --- 景点标识 --- */
    spotId: spot.id,
    spot: spot,
    name: spot.name,
    en: spot.en,
    seal: spot.seal,
    district: spot.district,
    adcode: spot.adcode,
    lat: spot.lat, lng: spot.lng, zoom: spot.zoom,
    level: spot.level,
    ticket: spot.ticket,
    openText: spot.openText,
    area: spot.area,
    theme: spot.theme,
    themeName: spot.themeName,
    tagline: spot.tagline,
    intro: spot.intro,
    highlights: spot.highlights,
    facilityQA: spot.facilityQA || [],

    /* --- 引擎参数 --- */
    area2: spot.area,
    dailyCap: sim.dailyCap,
    comfortCap: sim.comfortCap,
    openMin: sim.openMin,
    closeMin: sim.closeMin,
    dayFactor: sim.dayFactor,
    tick: 15,
    canvas: { w: 720, h: 480 },

    zones,
    edges: sim.edges,
    dining: sim.dining,
    personas,
    arrivals: sim.arrivals,
    weather: sim.weather,
    roads: sim.roads,
    gates: sim.gates,
    events: sim.events || [],

    sources: AF.SOURCES,
    riskLevels: AF.RISK_LEVELS
  };

  cfg.zoneById = {};
  cfg.zones.forEach(z => { cfg.zoneById[z.id] = z; });
  cfg.diningByZone = {};
  cfg.dining.forEach(d => { (cfg.diningByZone[d.zone] = cfg.diningByZone[d.zone] || []).push(d); });
  cfg.gateIds = cfg.gates.map(g => g.id);
  /* 备用通道边（defaultClosed 的 trail 边），供智能体启用逻辑使用 */
  cfg.trailEdge = cfg.edges.find(e => e.defaultClosed);
  /* 默认选中分区：取热度最高的非门区 */
  cfg.defaultZone = (zones.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0))
    .find(z => z.kind !== 'gate') || zones[0]).id;

  return cfg;
};

/* ---------- 初始 CFG：默认第一个景点（黄鹤楼） ---------- */
AF.DEFAULT_SPOT = (new URLSearchParams(location.search).get('spot')) || AF.SPOTS[0].id;
AF.CFG = AF.buildCfg(AF.DEFAULT_SPOT);
