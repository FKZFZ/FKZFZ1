/* ============================================================
 * spots.js — 武汉主要景点数据层（多景点切换的数据源）
 * ------------------------------------------------------------
 * 每个景点包含：
 *   meta    名称 / 经纬度（GCJ-02，高德坐标系）/ adcode / 门票 / 开放时间
 *   intro   景点介绍
 *   highlights 游玩项目
 *   theme   页面主题风格 key（对应 style.css 的 body[data-theme]）
 *   sim     仿真配置：zones / edges / dining / arrivals / roads / gates / events
 * 画像偏好 prefs 由 config.js 按 zone 的 tags/pop 自动生成，避免六份手写。
 * ============================================================ */
window.AF = window.AF || {};

(function () {
  /* ---------- 武汉 11 月下旬基础天气（小时级，可被高德实时天气覆盖展示口径） ---------- */
  function makeWeather(o) {
    o = o || {};
    const base = [
      { h: 8,  temp: 10, rain: 0.0, wind: 2, vis: 10 },
      { h: 9,  temp: 12, rain: 0.0, wind: 2, vis: 10 },
      { h: 10, temp: 14, rain: 0.0, wind: 3, vis: 9 },
      { h: 11, temp: 16, rain: 0.2, wind: 3, vis: 9 },
      { h: 12, temp: 17, rain: 0.5, wind: 3, vis: 8 },
      { h: 13, temp: 18, rain: 1.2, wind: 4, vis: 7 },
      { h: 14, temp: 17, rain: 2.8, wind: 4, vis: 6 },
      { h: 15, temp: 16, rain: 4.5, wind: 5, vis: 4 },
      { h: 16, temp: 14, rain: 3.2, wind: 4, vis: 5 },
      { h: 17, temp: 13, rain: 1.2, wind: 3, vis: 7 },
      { h: 18, temp: 12, rain: 0.3, wind: 3, vis: 9 }
    ];
    return base.map(w => ({
      h: w.h,
      temp: Math.round((w.temp + (o.tempDelta || 0)) * 10) / 10,
      rain: Math.round(w.rain * (o.rainScale === undefined ? 1 : o.rainScale) * 10) / 10,
      wind: Math.max(1, w.wind + (o.windDelta || 0)),
      vis: Math.max(2, Math.round((w.vis + (o.visDelta || 0)) * 10) / 10)
    }));
  }

  /* ---------- 通用道路饱和度形状（早晚双峰，主入口更高） ---------- */
  function makeRoads(o) {
    o = o || {};
    const shape = [0.30, 0.68, 0.90, 0.85, 0.58, 0.48, 0.44, 0.40, 0.34, 0.28, 0.18];
    const mk = f => { const r = {}; for (let h = 8; h <= 18; h++) r[h] = Math.round(Math.min(0.99, shape[h - 8] * f) * 100) / 100; return r; };
    return { main: mk(o.main || 1), side: mk(o.side || 0.72) };
  }

  const SPOTS = [

    /* ================= 1. 黄鹤楼 · 古风 ================= */
    {
      id: 'huanghelou',
      name: '黄鹤楼',
      en: 'Yellow Crane Tower',
      seal: '鹤',                      /* 品牌印章字 */
      district: '武昌区',
      adcode: '420106',
      lat: 30.54465, lng: 114.30425,
      zoom: 15.6,
      level: '国家 5A 级景区',
      ticket: '¥70（学生 / 长者半价）',
      openText: '08:00–18:00 · 17:00 停止入园',
      area: '公园面积约 40 万 m²',
      theme: 'gufeng',
      themeName: '古风',
      tagline: '天下江山第一楼',
      intro: '矗立于蛇山之巅、濒临万里长江，与岳阳楼、滕王阁并称江南三大名楼。始建于三国吴黄武二年（公元 223 年），历代屡毁屡建，今楼为 1985 年重建，楼高五层、金瓦朱柱。崔颢一句「晴川历历汉阳树，烟花三月下扬州」让它名扬天下；登顶可尽览武汉三镇与长江大桥，「极目楚天舒」。',
      highlights: [
        { name: '主楼登顶揽胜', desc: '五层主楼逐层观景，顶层俯瞰三镇两江，楼内有《白云黄鹤》陶瓷壁画', dur: '40 min', indoor: false, tag: '必打卡' },
        { name: '千帆亭观江落日', desc: '临江平台正对长江大桥，傍晚千帆过尽是最佳摄影位', dur: '30 min', indoor: false, tag: '摄影' },
        { name: '白云泉石刻寻幽', desc: '古泉石刻与竹林小径，人流较少的清幽一角', dur: '25 min', indoor: false, tag: '清幽' },
        { name: '《夜上黄鹤楼》光影演艺', desc: '夜间沉浸式光影秀（需另购票），日间在中枢广场有民俗小剧场', dur: '35 min', indoor: true, tag: '演艺' },
        { name: '落梅轩园林', desc: '仿古建筑群与梅园，楚文化展陈与文创小店集中地', dur: '30 min', indoor: false, tag: '园林' }
      ],
      facilityQA: [
        { match: /主楼|登楼|黄鹤楼.*楼/, answer: c => `主楼实行分层限流（同时段承载约 ${AF.util.int(1800)} 人）。当前登楼排队区负载 ${c.facilityLoad || '—'}。建议 10:00 前或 15:30 后登楼，光线好、人更少。` },
        { match: /演出|夜上|光影/, answer: () => '日间 11:00 / 15:00 中枢广场有民俗小剧场；《夜上黄鹤楼》为夜间光影秀，需另购票。散场时人流向广场与南门集中，系统会自动分流。' },
        { match: /门票|预约|购票/, answer: () => '门票 ¥70，节假日建议提前在官方渠道实名预约。南门为主入口，东门临近地铁与停车场。' }
      ],
      sim: {
        dailyCap: 30000, comfortCap: 16300, dayFactor: 1.5,
        openMin: 8 * 60, closeMin: 18 * 60,
        gates: [
          { id: 'southGate', share: 0.7, road: 'main' },
          { id: 'eastGate', share: 0.3, road: 'side' }
        ],
        zones: [
          { id: 'southGate', name: '南门票务广场', x: 370, y: 430, cap: 3000, hard: 3900, kind: 'gate', outdoor: false, dwell: 18, r: 26, desc: '主入口 / 安检 / 换乘', tags: ['food'], pop: 0.4 },
          { id: 'parkMain', name: '公园中轴线', x: 360, y: 340, cap: 2800, hard: 3600, kind: 'artery', outdoor: true, dwell: 20, r: 24, desc: '南门至主楼主轴步道', tags: ['photo'], pop: 0.6 },
          { id: 'towerQueue', name: '主楼排队区', x: 350, y: 250, cap: 1800, hard: 2400, kind: 'artery', outdoor: true, dwell: 25, r: 20, desc: '登楼瓶颈 / 分层放行', tags: [], pop: 0.8 },
          { id: 'towerTop', name: '主楼观景层', x: 352, y: 155, cap: 1200, hard: 1800, kind: 'spot', outdoor: false, dwell: 40, r: 20, desc: '核心景观 / 限流登顶', tags: ['landmark', 'photo', 'culture'], pop: 1.0 },
          { id: 'qianfan', name: '千帆亭江畔平台', x: 165, y: 190, cap: 1500, hard: 2000, kind: 'spot', outdoor: true, dwell: 35, r: 20, desc: '观长江大桥 / 落日摄影', tags: ['photo', 'nature'], pop: 0.75 },
          { id: 'baihe', name: '白云泉石刻区', x: 225, y: 335, cap: 900, hard: 1200, kind: 'spot', outdoor: true, dwell: 25, r: 16, desc: '古泉石刻 / 竹林幽径', tags: ['culture', 'quiet'], pop: 0.4 },
          { id: 'luomei', name: '落梅轩园林区', x: 505, y: 235, cap: 1300, hard: 1700, kind: 'spot', outdoor: true, dwell: 30, r: 18, desc: '仿古园林 / 楚文化展陈', tags: ['culture', 'photo'], pop: 0.55 },
          { id: 'showArea', name: '中枢演艺广场', x: 480, y: 375, cap: 1600, hard: 2200, kind: 'service', outdoor: true, dwell: 35, r: 20, desc: '民俗小剧场 / 文创餐饮', tags: ['food', 'kids'], pop: 0.6 },
          { id: 'eastGate', name: '东门游客中心', x: 625, y: 330, cap: 2200, hard: 2900, kind: 'gate', outdoor: false, dwell: 16, r: 24, desc: '次入口 / 地铁与停车', tags: [], pop: 0.3 }
        ],
        edges: [
          { id: 'e1', a: 'southGate', b: 'parkMain', min: 6, cap: 110, mode: 'walk', exposure: 0.6 },
          { id: 'e2', a: 'parkMain', b: 'towerQueue', min: 8, cap: 90, mode: 'walk', exposure: 0.6 },
          { id: 'e3', a: 'towerQueue', b: 'towerTop', min: 10, cap: 30, mode: 'walk', exposure: 0.2 },
          { id: 'e4', a: 'parkMain', b: 'baihe', min: 7, cap: 60, mode: 'walk', exposure: 0.7 },
          { id: 'e5', a: 'baihe', b: 'qianfan', min: 12, cap: 40, mode: 'walk', exposure: 0.9 },
          { id: 'e6', a: 'towerTop', b: 'qianfan', min: 15, cap: 25, mode: 'walk', exposure: 1.0 },
          { id: 'e7', a: 'parkMain', b: 'luomei', min: 6, cap: 70, mode: 'walk', exposure: 0.6 },
          { id: 'e8', a: 'luomei', b: 'towerQueue', min: 9, cap: 50, mode: 'walk', exposure: 0.6 },
          { id: 'e9', a: 'luomei', b: 'showArea', min: 8, cap: 65, mode: 'walk', exposure: 0.5 },
          { id: 'e10', a: 'showArea', b: 'eastGate', min: 8, cap: 80, mode: 'walk', exposure: 0.6 },
          { id: 'e11', a: 'showArea', b: 'southGate', min: 12, cap: 70, mode: 'walk', exposure: 0.7 },
          { id: 'e12', a: 'luomei', b: 'eastGate', min: 10, cap: 60, mode: 'walk', exposure: 0.7 },
          { id: 'e13', a: 'towerTop', b: 'luomei', min: 10, cap: 30, mode: 'walk', exposure: 0.8 }
        ],
        dining: [
          { id: 'd1', zone: 'towerTop', name: '楼顶层茶座', seats: 80, r: 2.2, style: '茶点', indoor: true, price: 58 },
          { id: 'd2', zone: 'showArea', name: '楚风食肆', seats: 320, r: 8.0, style: '楚菜简餐', indoor: true, price: 45 },
          { id: 'd3', zone: 'southGate', name: '南门小吃街', seats: 400, r: 10.0, style: '小吃', indoor: false, price: 32 },
          { id: 'd4', zone: 'qianfan', name: '江畔茶舍', seats: 150, r: 4.0, style: '茶饮', indoor: false, price: 36 }
        ],
        arrivals: { 8: 600, 9: 2000, 10: 3200, 11: 2900, 12: 2100, 13: 1800, 14: 1600, 15: 1300, 16: 900, 17: 450, 18: 150 },
        weather: makeWeather({}),
        roads: makeRoads({ main: 1, side: 0.7 }),
        events: [
          { ev: 'storm' }, { ev: 'surge' },
          { ev: 'show', zone: 'showArea', amt: 850, title: '民俗小剧场散场', desc: '850 人 5 分钟内涌入中枢演艺广场，系统已触发向落梅轩与南门分流' },
          { ev: 'road' }
        ]
      }
    },

    /* ================= 2. 东湖 · 自然生态 ================= */
    {
      id: 'donghu',
      name: '东湖风景区',
      en: 'East Lake',
      seal: '湖',
      district: '洪山区 / 武昌区',
      adcode: '420111',
      lat: 30.5566, lng: 114.3712,
      zoom: 13.2,
      level: '国家 5A 级景区',
      ticket: '大门免费 · 部分景点收费',
      openText: '绿道全天开放 · 管控点 08:00–18:00',
      area: '水域 33 km² · 绿道约百公里',
      theme: 'eco',
      themeName: '自然生态',
      tagline: '武汉城市绿心',
      intro: '中国第二大的城中湖，水域 33 平方公里，湖岸线曲折长达百余公里，由听涛、磨山、落雁三大景区与百公里东湖绿道串联。春赏樱、夏看荷、秋观叶、冬候鸟，骑行、徒步、游船、野餐各得其乐，是武汉人周末的「城市绿心」，也是国家级湿地公园所在地。',
      highlights: [
        { name: '东湖绿道骑行', desc: '湖中道 / 郊野道百公里绿道，全线可租公共自行车，湖风拂面', dur: '90 min', indoor: false, tag: '运动' },
        { name: '楚天台登临磨山', desc: '磨山之巅楚天台，一览东湖全景，楚城楚市古意盎然', dur: '50 min', indoor: false, tag: '登高' },
        { name: '东湖之眼摩天轮', desc: '湖畔粉色摩天轮，一圈约 15 分钟，日落时分湖景最佳', dur: '30 min', indoor: false, tag: '打卡' },
        { name: '听涛竹径漫步', desc: '听涛景区碧潭观鱼、行吟阁畔竹径，屈原纪念馆在侧', dur: '40 min', indoor: false, tag: '漫步' },
        { name: '湖光沙滩与游船', desc: '水上乐园与观光游船码头，亲子戏水与湖上观光', dur: '60 min', indoor: false, tag: '亲子' }
      ],
      facilityQA: [
        { match: /骑行|自行车|绿道/, answer: c => `绿道骑行段当前负载 ${c.facilityLoad || '—'}。全线约百公里，湖中道最热门；雨天路滑时系统会降低推荐权重，建议改走室内场馆或茶舍避雨。` },
        { match: /游船|船/, answer: () => '观光游船在听涛与磨山码头均有班次，大风（≥5 级）或强降雨时停航，请以码头公告为准。' },
        { match: /摩天轮|东湖之眼/, answer: () => '东湖之眼摩天轮单圈约 15 分钟，日落前半小时排队最长；大风天气会临时停运。' }
      ],
      sim: {
        dailyCap: 45000, comfortCap: 20100, dayFactor: 1.5,
        openMin: 8 * 60, closeMin: 18 * 60,
        gates: [
          { id: 'tingtaoGate', share: 0.6, road: 'main' },
          { id: 'moshanGate', share: 0.4, road: 'side' }
        ],
        zones: [
          { id: 'tingtaoGate', name: '听涛大门集散', x: 140, y: 410, cap: 2800, hard: 3600, kind: 'gate', outdoor: false, dwell: 16, r: 26, desc: '主入口 / 停车 / 租车', tags: ['food'], pop: 0.4 },
          { id: 'tingtao', name: '听涛竹径湖岸', x: 235, y: 330, cap: 2600, hard: 3400, kind: 'spot', outdoor: true, dwell: 45, r: 24, desc: '碧潭观鱼 / 行吟阁', tags: ['nature', 'quiet', 'photo'], pop: 0.7 },
          { id: 'liyuan', name: '梨园文创市集', x: 120, y: 255, cap: 900, hard: 1300, kind: 'service', outdoor: false, dwell: 30, r: 16, desc: '文创 / 轻食 / 雨天备选', tags: ['food', 'kids'], pop: 0.45 },
          { id: 'waterPark', name: '湖光沙滩水乐园', x: 330, y: 415, cap: 1800, hard: 2400, kind: 'spot', outdoor: true, dwell: 60, r: 20, desc: '亲子戏水 / 沙滩', tags: ['kids', 'nature'], pop: 0.65 },
          { id: 'greenway', name: '绿道骑行段', x: 395, y: 300, cap: 3200, hard: 4200, kind: 'artery', outdoor: true, dwell: 50, r: 26, desc: '湖中道 / 骑步分离', tags: ['nature', 'photo'], pop: 0.85 },
          { id: 'eastEye', name: '东湖之眼摩天轮', x: 300, y: 175, cap: 1500, hard: 2000, kind: 'spot', outdoor: true, dwell: 35, r: 20, desc: '地标打卡 / 日落最佳', tags: ['landmark', 'photo', 'kids'], pop: 0.8 },
          { id: 'chuitun', name: '吹氲湖畔观景台', x: 470, y: 175, cap: 1600, hard: 2100, kind: 'spot', outdoor: true, dwell: 30, r: 18, desc: '湖景平台 / 咖啡', tags: ['photo', 'nature'], pop: 0.6 },
          { id: 'maanshan', name: '马鞍山森林公园', x: 490, y: 330, cap: 1400, hard: 1900, kind: 'spot', outdoor: true, dwell: 55, r: 20, desc: '森林步道 / 野餐草坪', tags: ['nature', 'quiet', 'kids'], pop: 0.5 },
          { id: 'moshan', name: '楚天台磨山顶', x: 585, y: 215, cap: 1800, hard: 2400, kind: 'spot', outdoor: true, dwell: 45, r: 20, desc: '楚城楚市 / 登高揽胜', tags: ['landmark', 'culture', 'photo'], pop: 0.9 },
          { id: 'moshanGate', name: '磨山大门', x: 640, y: 105, cap: 2500, hard: 3200, kind: 'gate', outdoor: false, dwell: 15, r: 24, desc: '次入口 / 樱园相邻', tags: [], pop: 0.3 },
          { id: 'backTrail', name: '马鞍山山径', x: 610, y: 390, cap: 800, hard: 1100, kind: 'trail', outdoor: true, dwell: 30, r: 14, desc: '备用分流步道（默认关闭）', tags: ['nature'], pop: 0.2 }
        ],
        edges: [
          { id: 'e1', a: 'tingtaoGate', b: 'tingtao', min: 8, cap: 90, mode: 'walk', exposure: 0.8 },
          { id: 'e2', a: 'tingtaoGate', b: 'waterPark', min: 10, cap: 70, mode: 'walk', exposure: 0.8 },
          { id: 'e3', a: 'tingtao', b: 'liyuan', min: 7, cap: 50, mode: 'walk', exposure: 0.5 },
          { id: 'e4', a: 'liyuan', b: 'eastEye', min: 14, cap: 40, mode: 'bike', exposure: 0.9 },
          { id: 'e5', a: 'tingtao', b: 'greenway', min: 12, cap: 60, mode: 'bike', exposure: 0.9 },
          { id: 'e6', a: 'greenway', b: 'eastEye', min: 10, cap: 55, mode: 'bike', exposure: 0.9 },
          { id: 'e7', a: 'greenway', b: 'chuitun', min: 13, cap: 50, mode: 'bike', exposure: 0.9 },
          { id: 'e8', a: 'greenway', b: 'maanshan', min: 9, cap: 45, mode: 'walk', exposure: 1.0 },
          { id: 'e9', a: 'chuitun', b: 'eastEye', min: 11, cap: 45, mode: 'walk', exposure: 1.0 },
          { id: 'e10', a: 'chuitun', b: 'moshan', min: 15, cap: 35, mode: 'walk', exposure: 0.9 },
          { id: 'e11', a: 'maanshan', b: 'moshan', min: 18, cap: 30, mode: 'walk', exposure: 1.0 },
          { id: 'e12', a: 'moshan', b: 'moshanGate', min: 10, cap: 60, mode: 'walk', exposure: 0.8 },
          { id: 'e13', a: 'waterPark', b: 'greenway', min: 9, cap: 55, mode: 'bike', exposure: 0.9 },
          { id: 'e14', a: 'maanshan', b: 'backTrail', min: 16, cap: 20, mode: 'trail', exposure: 1.0, defaultClosed: true },
          { id: 'e15', a: 'backTrail', b: 'moshanGate', min: 20, cap: 18, mode: 'trail', exposure: 1.0, defaultClosed: true }
        ],
        dining: [
          { id: 'd1', zone: 'tingtao', name: '湖畔野餐营地', seats: 200, r: 5.0, style: '轻食野餐', indoor: false, price: 42 },
          { id: 'd2', zone: 'greenway', name: '绿道能量补给站', seats: 180, r: 4.5, style: '快餐饮品', indoor: false, price: 30 },
          { id: 'd3', zone: 'moshanGate', name: '楚城市集', seats: 350, r: 9.0, style: '小吃集市', indoor: false, price: 40 },
          { id: 'd4', zone: 'chuitun', name: '吹氲湖景咖啡', seats: 120, r: 3.0, style: '咖啡简餐', indoor: true, price: 48 },
          { id: 'd5', zone: 'liyuan', name: '梨园茶点铺', seats: 140, r: 3.6, style: '茶点', indoor: true, price: 28 }
        ],
        arrivals: { 8: 900, 9: 2600, 10: 4200, 11: 3900, 12: 2800, 13: 2400, 14: 2200, 15: 1800, 16: 1300, 17: 700, 18: 250 },
        weather: makeWeather({ tempDelta: -1, windDelta: 2 }),
        roads: makeRoads({ main: 0.95, side: 0.8 }),
        events: [
          { ev: 'storm' }, { ev: 'surge' },
          { ev: 'ride', zone: 'eastEye', title: '东湖之眼临时检修', desc: '摩天轮暂停运营 30 分钟，排队游客已引导至绿道与湖景咖啡分流' },
          { ev: 'road' }
        ]
      }
    },

    /* ================= 3. 湖北省博物馆 · 文博 ================= */
    {
      id: 'hbsbwg',
      name: '湖北省博物馆',
      en: 'Hubei Provincial Museum',
      seal: '楚',
      district: '武昌区 · 东湖路',
      adcode: '420106',
      lat: 30.5614, lng: 114.3546,
      zoom: 16.2,
      level: '国家一级博物馆',
      ticket: '免费 · 实名预约',
      openText: '周二至周日 08:30–17:00 · 周一闭馆',
      area: '馆藏文物 26 万余件',
      theme: 'wenbo',
      themeName: '文博',
      tagline: '曾侯乙编钟 · 越王勾践剑',
      intro: '国家一级博物馆、中央地方共建国家级博物馆，馆藏文物 26 万余件。曾侯乙编钟、越王勾践剑、元青花四爱图梅瓶、郧县人头骨化石并称四大镇馆之宝。编钟演奏厅每日数场演出，复制件编钟奏响两千四百年前的楚声，是读懂荆楚文明的第一站。',
      highlights: [
        { name: '曾侯乙展厅', desc: '国宝编钟原件与青铜礼器群，全馆核心，高峰期限流进入', dur: '50 min', indoor: true, tag: '镇馆之宝' },
        { name: '越王勾践剑特展', desc: '「天下第一剑」独立展柜，千年不锈的青铜传奇', dur: '25 min', indoor: true, tag: '必看' },
        { name: '编钟乐舞演出', desc: '演奏厅整点场次，复制编钟现场奏响《楚商》《梅花三弄》', dur: '30 min', indoor: true, tag: '演艺' },
        { name: '楚文化展', desc: '漆器、简牍与丝绸，系统呈现楚国八百年', dur: '45 min', indoor: true, tag: '常设' },
        { name: '文创与盖章', desc: '编钟雪糕、青铜纹样盖章本，中庭文创店人气最高', dur: '20 min', indoor: true, tag: '文创' }
      ],
      facilityQA: [
        { match: /编钟|演出|场次/, answer: () => '编钟演出在演奏厅整点开场（约 10:30 / 14:00 / 15:30，以当日公告为准），每场约 30 分钟、座位有限。散场时人流集中涌向曾侯乙展厅，系统会提前预警分流。' },
        { match: /预约|门票|进馆/, answer: () => '免费但需实名预约（官方公众号 / 官网），节假日名额紧张，建议提前 3–5 天预约。入馆走东侧核验口，团队与散客分通道。' },
        { match: /周一|闭馆/, answer: () => '周一闭馆（法定节假日除外）。开放时间 08:30–17:00，16:00 停止入馆。' }
      ],
      sim: {
        dailyCap: 15000, comfortCap: 7300, dayFactor: 1.4,
        openMin: 8.5 * 60, closeMin: 17 * 60,
        gates: [
          { id: 'entryGate', share: 0.75, road: 'main' },
          { id: 'northGate', share: 0.25, road: 'side' }
        ],
        zones: [
          { id: 'entryGate', name: '预约核验入口', x: 360, y: 435, cap: 1500, hard: 2000, kind: 'gate', outdoor: false, dwell: 15, r: 22, desc: '实名核验 / 安检', tags: [], pop: 0.3 },
          { id: 'plaza', name: '中庭文创广场', x: 360, y: 365, cap: 1200, hard: 1600, kind: 'service', outdoor: false, dwell: 30, r: 20, desc: '文创 / 咖啡 / 盖章', tags: ['food', 'kids'], pop: 0.6 },
          { id: 'chuHall', name: '楚文化展厅', x: 195, y: 320, cap: 900, hard: 1200, kind: 'spot', outdoor: false, dwell: 45, r: 18, desc: '漆器简牍 / 楚国八百年', tags: ['culture', 'quiet'], pop: 0.65 },
          { id: 'zengHall', name: '曾侯乙展厅', x: 360, y: 270, cap: 700, hard: 1000, kind: 'spot', outdoor: false, dwell: 50, r: 18, desc: '编钟国宝 / 高峰限流', tags: ['landmark', 'culture'], pop: 1.0 },
          { id: 'swordHall', name: '越王剑特展厅', x: 525, y: 320, cap: 700, hard: 1000, kind: 'spot', outdoor: false, dwell: 25, r: 16, desc: '天下第一剑', tags: ['landmark', 'culture', 'photo'], pop: 0.9 },
          { id: 'porcelainHall', name: '瓷器专题展厅', x: 195, y: 180, cap: 600, hard: 850, kind: 'spot', outdoor: false, dwell: 40, r: 15, desc: '元青花四爱图梅瓶', tags: ['culture', 'quiet'], pop: 0.5 },
          { id: 'bianzhongHall', name: '编钟演奏厅', x: 525, y: 175, cap: 800, hard: 1100, kind: 'artery', outdoor: false, dwell: 35, r: 18, desc: '整点演出 / 固定座席', tags: ['culture'], pop: 0.8 },
          { id: 'northGate', name: '北门 · 连东湖绿道', x: 360, y: 80, cap: 900, hard: 1200, kind: 'gate', outdoor: false, dwell: 12, r: 18, desc: '出口 / 东湖换乘', tags: [], pop: 0.25 }
        ],
        edges: [
          { id: 'e1', a: 'entryGate', b: 'plaza', min: 5, cap: 120, mode: 'walk', exposure: 0.2 },
          { id: 'e2', a: 'plaza', b: 'chuHall', min: 6, cap: 70, mode: 'walk', exposure: 0 },
          { id: 'e3', a: 'plaza', b: 'zengHall', min: 7, cap: 60, mode: 'walk', exposure: 0 },
          { id: 'e4', a: 'plaza', b: 'swordHall', min: 6, cap: 70, mode: 'walk', exposure: 0 },
          { id: 'e5', a: 'chuHall', b: 'porcelainHall', min: 8, cap: 45, mode: 'walk', exposure: 0 },
          { id: 'e6', a: 'porcelainHall', b: 'zengHall', min: 9, cap: 40, mode: 'walk', exposure: 0 },
          { id: 'e7', a: 'swordHall', b: 'bianzhongHall', min: 8, cap: 50, mode: 'walk', exposure: 0 },
          { id: 'e8', a: 'bianzhongHall', b: 'zengHall', min: 9, cap: 40, mode: 'walk', exposure: 0 },
          { id: 'e9', a: 'zengHall', b: 'northGate', min: 10, cap: 55, mode: 'walk', exposure: 0.2 },
          { id: 'e10', a: 'porcelainHall', b: 'northGate', min: 11, cap: 40, mode: 'walk', exposure: 0.2 },
          { id: 'e11', a: 'bianzhongHall', b: 'northGate', min: 11, cap: 45, mode: 'walk', exposure: 0.2 }
        ],
        dining: [
          { id: 'd1', zone: 'plaza', name: '博观咖啡', seats: 150, r: 4.0, style: '咖啡轻食', indoor: true, price: 42 },
          { id: 'd2', zone: 'plaza', name: '编钟雪糕文创铺', seats: 60, r: 6.0, style: '文创甜品', indoor: true, price: 25 },
          { id: 'd3', zone: 'bianzhongHall', name: '演奏厅茶座', seats: 100, r: 2.5, style: '茶饮', indoor: true, price: 38 }
        ],
        arrivals: { 8: 500, 9: 1500, 10: 2400, 11: 2000, 12: 1300, 13: 1100, 14: 900, 15: 700, 16: 300, 17: 0 },
        weather: makeWeather({ rainScale: 0.5 }),
        roads: makeRoads({ main: 0.85, side: 0.6 }),
        events: [
          { ev: 'surge' },
          { ev: 'show', zone: 'bianzhongHall', amt: 300, title: '编钟演出散场', desc: '300 人散场涌向曾侯乙展厅方向，系统提前 15 分钟预警并开放备用通道' },
          { ev: 'road' }, { ev: 'storm' }
        ]
      }
    },

    /* ================= 4. 户部巷 · 市井 ================= */
    {
      id: 'hubuxiang',
      name: '户部巷',
      en: 'Hubu Alley',
      seal: '巷',
      district: '武昌区 · 司门口',
      adcode: '420106',
      lat: 30.5451, lng: 114.3062,
      zoom: 16.8,
      level: '「汉味小吃第一巷」',
      ticket: '免费开放',
      openText: '全天开放 · 食肆集中于 08:00–20:00',
      area: '主街长约 600 m',
      theme: 'market',
      themeName: '市井烟火',
      tagline: '汉味早点第一巷',
      intro: '临江而生的百年老街，北接解放路、西望长江大桥，素有「汉味小吃第一巷」之称。热干面、三鲜豆皮、糊汤粉、面窝、汤包的烟火气在几百米青石板路上蒸腾；出巷即是武昌城门遗址与临江观景平台，「过早」之后正好登桥看江。',
      highlights: [
        { name: '热干面「过早」', desc: '芝麻酱香是武汉早晨的开场白，蔡林记等老字号扎堆', dur: '15 min', indoor: false, tag: '必吃' },
        { name: '三鲜豆皮现做档', desc: '蛋皮包糯米鲜肉，铁锅现煎现切，排队也要等', dur: '25 min', indoor: false, tag: '排队王' },
        { name: '粮道街十字路口', desc: '本地人更爱的支线：糊汤粉配油条、蛋酒，一碗见江湖', dur: '30 min', indoor: false, tag: '本地味' },
        { name: '长江大桥观景台', desc: '巷尾临江出口，仰观大桥、俯瞰江滩，夜晚灯光最佳', dur: '20 min', indoor: false, tag: '江景' },
        { name: '武昌城门城墙段', desc: '老武昌城门遗址与城墙步道，市井之上的历史注脚', dur: '25 min', indoor: false, tag: '古迹' }
      ],
      facilityQA: [
        { match: /停车|开车/, answer: c => '巷内禁行机动车，建议停司门口商圈地下停车场或地铁 5 号线司门口黄鹤楼站步行前往。当前进场道路饱和度 ' + (c.roadMain || '—') + '。' },
        { match: /几点|时间|过早/, answer: () => '食肆清晨 6 点起陆续开门，「过早」高峰 7:30–9:30，午后到傍晚是游客高峰；系统演示时段为 08:00–18:00。' },
        { match: /厕所|洗手间/, answer: () => '主街中段与临江出口各有一处公共卫生间，高峰期请留意引导屏排队提示。' }
      ],
      sim: {
        dailyCap: 40000, comfortCap: 13800, dayFactor: 1.45,
        openMin: 8 * 60, closeMin: 18 * 60,
        gates: [
          { id: 'eastGate', share: 0.65, road: 'main' },
          { id: 'westGate', share: 0.35, road: 'side' }
        ],
        zones: [
          { id: 'eastGate', name: '户部巷东口', x: 630, y: 400, cap: 2200, hard: 2900, kind: 'gate', outdoor: false, dwell: 12, r: 24, desc: '主入口 / 牌坊打卡', tags: ['photo'], pop: 0.45 },
          { id: 'mainN', name: '主街北段', x: 500, y: 330, cap: 2000, hard: 2800, kind: 'artery', outdoor: true, dwell: 35, r: 22, desc: '窄街核心 / 老字号带', tags: ['food'], pop: 0.9 },
          { id: 'cityWall', name: '武昌城门城墙段', x: 565, y: 185, cap: 900, hard: 1300, kind: 'spot', outdoor: true, dwell: 25, r: 16, desc: '城门遗址 / 城墙步道', tags: ['culture', 'photo'], pop: 0.5 },
          { id: 'stalls', name: '小吃摊群集中区', x: 395, y: 250, cap: 2200, hard: 3000, kind: 'service', outdoor: true, dwell: 45, r: 24, desc: '豆皮 / 汤包 / 面窝', tags: ['food', 'kids'], pop: 0.95 },
          { id: 'liangdao', name: '粮道街十字路口', x: 255, y: 300, cap: 1500, hard: 2100, kind: 'spot', outdoor: true, dwell: 40, r: 20, desc: '糊汤粉 / 蛋酒 · 本地味', tags: ['food', 'quiet'], pop: 0.7 },
          { id: 'mainS', name: '主街南段', x: 300, y: 390, cap: 1900, hard: 2600, kind: 'artery', outdoor: true, dwell: 30, r: 22, desc: '南行通道 / 特产手信', tags: ['food'], pop: 0.7 },
          { id: 'riverExit', name: '临江出口 · 大桥观景台', x: 150, y: 195, cap: 1300, hard: 1800, kind: 'spot', outdoor: true, dwell: 25, r: 18, desc: '观长江大桥 / 江滩', tags: ['photo', 'nature', 'landmark'], pop: 0.8 },
          { id: 'westGate', name: '临江门', x: 85, y: 330, cap: 1800, hard: 2400, kind: 'gate', outdoor: false, dwell: 10, r: 22, desc: '次入口 / 江滩方向', tags: [], pop: 0.3 }
        ],
        edges: [
          { id: 'e1', a: 'eastGate', b: 'mainN', min: 5, cap: 100, mode: 'walk', exposure: 0.7 },
          { id: 'e2', a: 'mainN', b: 'stalls', min: 4, cap: 90, mode: 'walk', exposure: 0.6 },
          { id: 'e3', a: 'mainN', b: 'cityWall', min: 8, cap: 55, mode: 'walk', exposure: 0.8 },
          { id: 'e4', a: 'stalls', b: 'liangdao', min: 6, cap: 80, mode: 'walk', exposure: 0.6 },
          { id: 'e5', a: 'stalls', b: 'mainS', min: 5, cap: 85, mode: 'walk', exposure: 0.6 },
          { id: 'e6', a: 'liangdao', b: 'mainS', min: 7, cap: 75, mode: 'walk', exposure: 0.6 },
          { id: 'e7', a: 'liangdao', b: 'riverExit', min: 8, cap: 60, mode: 'walk', exposure: 0.7 },
          { id: 'e8', a: 'mainS', b: 'westGate', min: 7, cap: 70, mode: 'walk', exposure: 0.7 },
          { id: 'e9', a: 'riverExit', b: 'westGate', min: 6, cap: 50, mode: 'walk', exposure: 0.9 },
          { id: 'e10', a: 'cityWall', b: 'riverExit', min: 12, cap: 35, mode: 'walk', exposure: 0.9 },
          { id: 'e11', a: 'mainS', b: 'riverExit', min: 9, cap: 60, mode: 'walk', exposure: 0.7 }
        ],
        dining: [
          { id: 'd1', zone: 'liangdao', name: '糊汤粉 · 粮道街老店', seats: 220, r: 6.0, style: '汉味早点', indoor: false, price: 18 },
          { id: 'd2', zone: 'stalls', name: '三鲜豆皮现做档', seats: 260, r: 7.0, style: '小吃', indoor: false, price: 22 },
          { id: 'd3', zone: 'mainN', name: '灌汤包名店', seats: 180, r: 5.0, style: '汤包', indoor: true, price: 25 },
          { id: 'd4', zone: 'riverExit', name: '江畔茶棚', seats: 120, r: 3.0, style: '茶饮', indoor: false, price: 20 },
          { id: 'd5', zone: 'mainS', name: '热干面手信铺', seats: 150, r: 4.2, style: '面点', indoor: true, price: 15 }
        ],
        arrivals: { 8: 300, 9: 800, 10: 1500, 11: 2600, 12: 3400, 13: 2800, 14: 2200, 15: 2400, 16: 3200, 17: 2600, 18: 800 },
        weather: makeWeather({}),
        roads: makeRoads({ main: 1, side: 0.75 }),
        events: [
          { ev: 'storm' }, { ev: 'surge' },
          { ev: 'show', zone: 'stalls', amt: 700, title: '汉味美食节开集', desc: '700 人集中涌向小吃摊群区，主街北段瞬时承压，系统启动单向通行与分流广播' },
          { ev: 'road' }
        ]
      }
    },

    /* ================= 5. 晴川阁 · 江景 ================= */
    {
      id: 'qingchuange',
      name: '晴川阁',
      en: 'Qingchuan Pavilion',
      seal: '川',
      district: '汉阳区 · 龟山东麓',
      adcode: '420105',
      lat: 30.5592, lng: 114.2848,
      zoom: 16.4,
      level: '荆楚名胜 · 与黄鹤楼隔江相望',
      ticket: '免费 · 登楼项目另计',
      openText: '08:30–17:30',
      area: '占地约 1 万 m²',
      theme: 'river',
      themeName: '江景',
      tagline: '晴川历历汉阳树',
      intro: '武汉三大名胜之一，踞龟山东麓、临江而立，与黄鹤楼隔江相望，取崔颢「晴川历历汉阳树」诗意得名。楼阁飞檐、碑廊刻石，明代镇水铁锁仍嵌于阁侧，见证江城防汛史。登阁凭栏，长江大桥从眼前跨过，是看江、看桥、看对岸黄鹤楼的最佳角度。',
      highlights: [
        { name: '主阁登临凭栏', desc: '三层飞檐主阁，凭栏看大江东去与对岸黄鹤楼', dur: '30 min', indoor: false, tag: '江景' },
        { name: '铁门关遗址', desc: '三国军事要塞遗址，晴川阁与龟山之间的千年关隘', dur: '20 min', indoor: false, tag: '古迹' },
        { name: '镇水铁锁碑廊', desc: '明代铸铁镇水锁与历代碑刻，江城防汛记忆', dur: '20 min', indoor: false, tag: '文博' },
        { name: '观水平台看桥', desc: '正对长江大桥桥墩的最佳机位，日落与夜景皆宜', dur: '25 min', indoor: false, tag: '摄影' },
        { name: '晴川桥步行', desc: '步行连晴川桥与龟山步道，可延伸半日游', dur: '40 min', indoor: false, tag: '漫步' }
      ],
      facilityQA: [
        { match: /黄鹤楼|对岸/, answer: () => '晴川阁与黄鹤楼隔江相望，轮渡中华路—晴川码头约 10 分钟可互达；在观水平台可直接拍到「一桥两楼」同框。' },
        { match: /轮渡|船|过江/, answer: () => '晴川码头有轮渡与游船班次，江风较大时注意停航公告；高峰期建议错峰乘船。' },
        { match: /停车/, answer: c => '园区车位有限，建议地铁 6 号线琴台站步行前往。当前进场道路饱和度 ' + (c.roadMain || '—') + '。' }
      ],
      sim: {
        dailyCap: 6000, comfortCap: 3950, dayFactor: 1.4,
        openMin: 8.5 * 60, closeMin: 17.5 * 60,
        gates: [
          { id: 'gate', share: 0.7, road: 'main' },
          { id: 'bridgeGate', share: 0.3, road: 'side' }
        ],
        zones: [
          { id: 'gate', name: '晴川阁入口', x: 360, y: 430, cap: 800, hard: 1100, kind: 'gate', outdoor: false, dwell: 12, r: 18, desc: '牌坊入口 / 服务', tags: [], pop: 0.3 },
          { id: 'tiemen', name: '铁门关遗址', x: 235, y: 345, cap: 500, hard: 700, kind: 'spot', outdoor: true, dwell: 20, r: 15, desc: '千年关隘遗址', tags: ['culture', 'quiet'], pop: 0.5 },
          { id: 'mainPav', name: '晴川阁主阁', x: 385, y: 250, cap: 600, hard: 900, kind: 'spot', outdoor: false, dwell: 30, r: 17, desc: '三层飞檐 / 登临凭栏', tags: ['landmark', 'photo', 'culture'], pop: 1.0 },
          { id: 'ironLock', name: '镇水铁锁碑廊', x: 275, y: 150, cap: 500, hard: 700, kind: 'spot', outdoor: true, dwell: 20, r: 14, desc: '明代铁锁 / 碑刻', tags: ['culture'], pop: 0.45 },
          { id: 'cuiwei', name: '翠微回廊', x: 505, y: 175, cap: 450, hard: 650, kind: 'artery', outdoor: false, dwell: 15, r: 14, desc: '主阁至北廊通道', tags: [], pop: 0.35 },
          { id: 'yuqing', name: '临江廊亭', x: 560, y: 290, cap: 400, hard: 600, kind: 'spot', outdoor: true, dwell: 25, r: 13, desc: '侧亭小憩 / 江风', tags: ['quiet', 'photo'], pop: 0.4 },
          { id: 'guanshui', name: '观水平台', x: 200, y: 230, cap: 500, hard: 750, kind: 'spot', outdoor: true, dwell: 25, r: 15, desc: '大桥机位 / 日落', tags: ['photo', 'nature', 'landmark'], pop: 0.8 },
          { id: 'bridgeGate', name: '晴川桥侧门', x: 640, y: 400, cap: 700, hard: 950, kind: 'gate', outdoor: false, dwell: 10, r: 17, desc: '桥下出口 / 龟山方向', tags: [], pop: 0.25 }
        ],
        edges: [
          { id: 'e1', a: 'gate', b: 'tiemen', min: 5, cap: 60, mode: 'walk', exposure: 0.7 },
          { id: 'e2', a: 'tiemen', b: 'mainPav', min: 7, cap: 50, mode: 'walk', exposure: 0.8 },
          { id: 'e3', a: 'gate', b: 'mainPav', min: 8, cap: 55, mode: 'walk', exposure: 0.7 },
          { id: 'e4', a: 'mainPav', b: 'cuiwei', min: 6, cap: 45, mode: 'walk', exposure: 0.3 },
          { id: 'e5', a: 'cuiwei', b: 'yuqing', min: 5, cap: 40, mode: 'walk', exposure: 0.7 },
          { id: 'e6', a: 'yuqing', b: 'bridgeGate', min: 8, cap: 50, mode: 'walk', exposure: 0.6 },
          { id: 'e7', a: 'cuiwei', b: 'bridgeGate', min: 10, cap: 40, mode: 'walk', exposure: 0.6 },
          { id: 'e8', a: 'mainPav', b: 'guanshui', min: 8, cap: 40, mode: 'walk', exposure: 0.9 },
          { id: 'e9', a: 'guanshui', b: 'ironLock', min: 6, cap: 35, mode: 'walk', exposure: 0.8 },
          { id: 'e10', a: 'ironLock', b: 'tiemen', min: 9, cap: 35, mode: 'walk', exposure: 0.9 }
        ],
        dining: [
          { id: 'd1', zone: 'mainPav', name: '晴川茶社', seats: 80, r: 2.0, style: '茶点', indoor: true, price: 35 },
          { id: 'd2', zone: 'guanshui', name: '江畔轻食铺', seats: 100, r: 2.8, style: '简餐饮品', indoor: false, price: 30 }
        ],
        arrivals: { 8: 150, 9: 450, 10: 700, 11: 600, 12: 350, 13: 300, 14: 280, 15: 250, 16: 180, 17: 60 },
        weather: makeWeather({ windDelta: 1 }),
        roads: makeRoads({ main: 0.7, side: 0.55 }),
        events: [
          { ev: 'storm' }, { ev: 'surge' }, { ev: 'road' }
        ]
      }
    },

    /* ================= 6. 归元寺 · 禅意 ================= */
    {
      id: 'guiyuansi',
      name: '归元寺',
      en: 'Guiyuan Temple',
      seal: '禅',
      district: '汉阳区 · 翠微路',
      adcode: '420105',
      lat: 30.5554, lng: 114.2637,
      zoom: 16.4,
      level: '湖北省重点寺院',
      ticket: '¥10（初一 / 十五或有调整）',
      openText: '08:00–17:00',
      area: '占地约 2.6 万 m²',
      theme: 'chan',
      themeName: '禅意',
      tagline: '五百罗汉数归元',
      intro: '武汉四大丛林之一，始建于清顺治十五年（1658 年），取佛经「归元性不二」之意得名。罗汉堂内五百尊罗汉金身各异，「数罗汉」是武汉人流传已久的民俗；晨钟暮鼓、竹影禅房，闹市之中难得一方静土，寺内素斋亦负盛名。',
      highlights: [
        { name: '罗汉堂数罗汉', desc: '五百罗汉塑像神态各异，按「男左女右」数到与自己年龄同数的一尊', dur: '30 min', indoor: true, tag: '民俗' },
        { name: '大雄宝殿礼佛', desc: '寺之中轴主殿，香客最集中处，初一十五香火鼎盛', dur: '25 min', indoor: true, tag: '中轴' },
        { name: '藏经阁静览', desc: '珍藏贝叶经与历代书法，阁前院落清幽', dur: '20 min', indoor: true, tag: '清幽' },
        { name: '素斋堂一餐', desc: '罗汉斋面与素点口碑久负，午市 11:00–13:00 最忙', dur: '40 min', indoor: true, tag: '素斋' },
        { name: '钟鼓楼院落漫步', desc: '双井古柏、钟鼓相对，绕寺一周约半小时', dur: '30 min', indoor: false, tag: '漫步' }
      ],
      facilityQA: [
        { match: /数罗汉|罗汉/, answer: c => `罗汉堂空间有限，实行限流（舒适承载约 500 人）。当前负载 ${c.facilityLoad || '—'}；初一、十五与春节香期请尽量早到。` },
        { match: /素斋|素面|吃斋/, answer: () => '素斋堂午市 11:00–13:00 最忙，罗汉斋面最受欢迎；错峰至 13:30 后基本无需排队。' },
        { match: /香火|初一|十五|烧香/, answer: () => '初一、十五香客集中，8:30–10:30 为进香高峰；寺内指定区域敬香，请配合现场引导。' }
      ],
      sim: {
        dailyCap: 12000, comfortCap: 6700, dayFactor: 1.3,
        openMin: 8 * 60, closeMin: 17 * 60,
        gates: [
          { id: 'shanGate', share: 0.8, road: 'main' },
          { id: 'northGate', share: 0.2, road: 'side' }
        ],
        zones: [
          { id: 'shanGate', name: '山门 · 售票处', x: 360, y: 435, cap: 1200, hard: 1600, kind: 'gate', outdoor: false, dwell: 14, r: 20, desc: '购票 / 安检 / 请香', tags: [], pop: 0.35 },
          { id: 'shuangjing', name: '钟鼓楼院落', x: 225, y: 345, cap: 700, hard: 1000, kind: 'service', outdoor: true, dwell: 25, r: 16, desc: '双井古柏 / 绕寺步道', tags: ['quiet', 'nature'], pop: 0.45 },
          { id: 'tianwang', name: '天王殿', x: 360, y: 350, cap: 900, hard: 1200, kind: 'spot', outdoor: false, dwell: 20, r: 17, desc: '中轴第一殿', tags: ['culture'], pop: 0.6 },
          { id: 'daxiong', name: '大雄宝殿', x: 360, y: 255, cap: 1100, hard: 1500, kind: 'spot', outdoor: false, dwell: 25, r: 19, desc: '主殿礼佛 / 香火集中', tags: ['landmark', 'culture'], pop: 0.95 },
          { id: 'luohan', name: '罗汉堂', x: 215, y: 215, cap: 500, hard: 800, kind: 'spot', indoor: true, outdoor: false, dwell: 30, r: 15, desc: '五百罗汉 / 严格限流', tags: ['landmark', 'culture', 'quiet'], pop: 1.0 },
          { id: 'cangjing', name: '藏经阁', x: 505, y: 215, cap: 600, hard: 850, kind: 'spot', outdoor: false, dwell: 20, r: 15, desc: '贝叶经 / 清幽院落', tags: ['culture', 'quiet'], pop: 0.4 },
          { id: 'chamber', name: '禅堂静区', x: 505, y: 120, cap: 400, hard: 600, kind: 'spot', outdoor: false, dwell: 25, r: 13, desc: '禅修体验 / 谢绝喧哗', tags: ['quiet'], pop: 0.3 },
          { id: 'zhaitang', name: '素斋堂', x: 225, y: 110, cap: 500, hard: 750, kind: 'service', outdoor: false, dwell: 40, r: 15, desc: '罗汉斋面 / 素点', tags: ['food'], pop: 0.6 },
          { id: 'northGate', name: '后山门', x: 360, y: 65, cap: 800, hard: 1100, kind: 'gate', outdoor: false, dwell: 10, r: 17, desc: '出口 / 翠微路方向', tags: [], pop: 0.2 }
        ],
        edges: [
          { id: 'e1', a: 'shanGate', b: 'tianwang', min: 5, cap: 80, mode: 'walk', exposure: 0.4 },
          { id: 'e2', a: 'shanGate', b: 'shuangjing', min: 6, cap: 50, mode: 'walk', exposure: 0.7 },
          { id: 'e3', a: 'shuangjing', b: 'tianwang', min: 7, cap: 45, mode: 'walk', exposure: 0.5 },
          { id: 'e4', a: 'tianwang', b: 'daxiong', min: 5, cap: 70, mode: 'walk', exposure: 0.3 },
          { id: 'e5', a: 'daxiong', b: 'luohan', min: 8, cap: 35, mode: 'walk', exposure: 0.3 },
          { id: 'e6', a: 'daxiong', b: 'cangjing', min: 8, cap: 40, mode: 'walk', exposure: 0.3 },
          { id: 'e7', a: 'shuangjing', b: 'luohan', min: 9, cap: 30, mode: 'walk', exposure: 0.7 },
          { id: 'e8', a: 'luohan', b: 'zhaitang', min: 7, cap: 30, mode: 'walk', exposure: 0.5 },
          { id: 'e9', a: 'cangjing', b: 'chamber', min: 6, cap: 30, mode: 'walk', exposure: 0.2 },
          { id: 'e10', a: 'chamber', b: 'northGate', min: 12, cap: 25, mode: 'walk', exposure: 0.8 },
          { id: 'e11', a: 'daxiong', b: 'northGate', min: 14, cap: 40, mode: 'walk', exposure: 0.8 },
          { id: 'e12', a: 'zhaitang', b: 'northGate', min: 13, cap: 25, mode: 'walk', exposure: 0.7 }
        ],
        dining: [
          { id: 'd1', zone: 'zhaitang', name: '归元素斋', seats: 260, r: 7.0, style: '素斋', indoor: true, price: 20 },
          { id: 'd2', zone: 'shuangjing', name: '双井茶寮', seats: 120, r: 3.2, style: '茶饮', indoor: false, price: 15 },
          { id: 'd3', zone: 'shanGate', name: '山门小吃铺', seats: 150, r: 4.0, style: '小吃', indoor: true, price: 12 }
        ],
        arrivals: { 8: 600, 9: 1500, 10: 2000, 11: 1600, 12: 800, 13: 600, 14: 500, 15: 450, 16: 300, 17: 100 },
        weather: makeWeather({ rainScale: 0.8 }),
        roads: makeRoads({ main: 0.8, side: 0.5 }),
        events: [
          { ev: 'surge' }, { ev: 'storm' },
          { ev: 'show', zone: 'daxiong', amt: 500, title: '香期法会集中进香', desc: '500 人集中入殿，大雄宝殿瞬时承压，罗汉堂同步收紧限流' },
          { ev: 'ride', zone: 'luohan', title: '罗汉堂进入硬限流', desc: '堂内人数逼近安全红线，启动「只出不进」，排队引导至藏经阁与素斋堂' }
        ]
      }
    }
  ];

  AF.SPOTS = SPOTS;
  AF.spotById = function (id) { return SPOTS.find(s => s.id === id) || SPOTS[0]; };

  /* 城市中心（高德地图初始视野）：武汉两江四岸 */
  AF.WUHAN_CENTER = { lng: 114.3162, lat: 30.5539, zoom: 11.8 };
})();
