/* ============================================================
 * advisor.js — AI 顾问（离线规则引擎 · 武汉多景点版）
 *
 * 设计说明：原型不接大模型，用「意图识别 → 状态取材 → 模板合成」
 * 三段式生成回答。所有数字都取自实时仿真状态 S 与景点配置，绝不编造；
 * 回答附带可跳转的行动建议（深链到对应页面）。
 * 真实落地时仅需把 answer() 换成 LLM 调用，把 ctx() 作为上下文注入。
 * ============================================================ */
window.AF = window.AF || {};

AF.Advisor = {
  /* ---------- 从全局状态取材（单一数据源，避免口径不一） ---------- */
  ctx(S) {
    const h = S.sim.history.length ? S.sim.history[S.sim.history.length - 1] : null;
    const w = h ? h.weather : AF.interpWeather(S.sim.minute);
    const total = AF.CFG.zones.reduce((s, z) => s + S.sim.occ[z.id], 0);
    const capSum = AF.CFG.zones.reduce((s, z) => s + z.cap, 0);
    const hot = S.risk.rows.filter(r => r.ratio >= 1.0);
    const warm = S.risk.rows.filter(r => r.ratio >= 0.9 && r.ratio < 1.0);
    const calm = S.risk.rows.slice().sort((a, b) => a.loadRatio - b.loadRatio).slice(0, 3);
    /* 未来降雨 */
    const nowH = S.sim.minute / 60;
    const lastH = AF.CFG.weather[AF.CFG.weather.length - 1].h;
    const rainSoon = AF.CFG.weather.filter(x => x.h >= Math.floor(nowH) && x.h <= Math.min(lastH, Math.ceil(nowH) + 3) && x.rain >= 2);
    const diningBest = S.dining.slice().sort((a, b) => a.wait - b.wait)[0];
    const diningWorst = S.dining[0];
    /* 高德实时天气（当前景点 adcode），失败则为 null */
    const liveWx = AF.AMapSvc && AF.AMapSvc.getSpotWeather ? AF.AMapSvc.getSpotWeather(AF.CFG.adcode) : null;
    const mainRoad = (AF.CFG.gates[0] || {}).road || 'main';
    const roadMain = AF.util.pct(AF.roadSatAt(S.sim.minute, mainRoad));
    return {
      time: AF.util.hhmm(S.sim.minute), minute: S.sim.minute, w, sev: h ? h.sev : 0,
      total, capSum, ratio: total / capSum, parkLevel: AF.Risk.level(total / capSum),
      hot, warm, calm, rainSoon, diningBest, diningWorst,
      worst: S.risk.rows[0], plan: S.touristPlan, alerts: S.alerts,
      liveWx, roadMain
    };
  },

  /* ---------- 意图识别 ----------
   * 顺序即优先级：景点 > 行程 > 餐饮 > 风险 > 客流 > 天气 > 设施 > 推荐。
   * 注意：风险先于天气判断，避免「风险」二字中的「风」误命中天气意图。
   */
  intent(q) {
    const s = q.toLowerCase();
    const has = (...ws) => ws.some(w => s.includes(w));
    /* 出行可行性：先于 spot/plan 判断，避免「能不能去/要不要去」被泛意图吞掉 */
    if (has('能不能去', '可不可以去', '要不要去', '值不值得去', '建议出行', '适合出行', '出行建议', '出发时间', '几点出发', '什么时候出发', '现在去合适', '现在去怎么', '出行分析')) return 'trip';
    if (has('介绍', '好玩', '有什么', '项目', '景点', '门票', '预约', '几点开门', '开放时间', '怎么走', '地址', '在哪')) return 'spot';
    if (has('规划', '行程', '路线', '动线', '安排', '怎么玩', '游览顺序', '先去', '带娃', '亲子', '老人', '父母', '情侣')) return 'plan';
    if (has('吃', '餐', '饭', '美食', '排队', '小吃', '咖啡', '茶', '素斋', '过早')) return 'dining';
    if (has('风险', '堵', '拥挤', '管控', '预警', '告警', '安全', '限流', '注意')) return 'risk';
    if (has('客流', '人数', '多少人', '人多', '人流', '满不满', '承载', '在园')) return 'flow';
    if (has('雨', '天气', '气温', '温度', '能见度', '下不下', '带伞', '冷', '热', '刮风', '风大', '风力', '几级风')) return 'weather';
    if (has('索道', '缆车', '摩天轮', '骑行', '绿道', '游船', '演出', '编钟', '关门', '闭园', '开园', '厕所', '停车', '轮渡', '数罗汉')) return 'facility';
    if (has('推荐', '哪里', '哪个', '去哪', '人少', '值得')) return 'recommend';
    if (has('你好', 'hi', 'hello', '在吗', '是谁', '能做什么', '帮助')) return 'hello';
    return 'unknown';
  },

  /* ---------- 匹配景点（支持别名） ---------- */
  matchSpot(q) {
    const ALIAS = {
      huanghelou: ['黄鹤楼', '鹤楼'],
      donghu: ['东湖', '磨山', '听涛', '绿道'],
      hbsbwg: ['省博', '湖北省博物馆', '博物馆', '编钟馆'],
      hubuxiang: ['户部巷', '粮道街'],
      qingchuange: ['晴川阁', '晴川'],
      guiyuansi: ['归元寺', '归元']
    };
    let best = null, bestLen = 0;
    AF.SPOTS.forEach(sp => {
      const names = [sp.name].concat(ALIAS[sp.id] || []);
      names.forEach(nm => {
        if (nm.length >= 2 && q.includes(nm) && nm.length > bestLen) { best = sp; bestLen = nm.length; }
      });
    });
    return best;
  },

  /* ---------- 分区名匹配（支持短名模糊） ---------- */
  matchZone(q) {
    let best = null, bestLen = 0;
    AF.CFG.zones.forEach(z => {
      /* 全名，或去掉通用后缀的短名 */
      const short = z.name.replace(/(集散|广场|排队区|观景层|观景台|遗址|碑廊|步道|步道区|集中区|十字路[口]?|大门|入口|出口|侧门|山门|检票口|售票处|游客中心|主街北段|主街南段|主阁|主殿)$/g, '');
      [z.name, short].forEach(nm => {
        if (nm && nm.length >= 2 && q.includes(nm) && nm.length > bestLen) { best = z; bestLen = nm.length; }
      });
    });
    return best;
  },

  /* ---------- 天气描述 ---------- */
  wxDesc(w, sev) {
    if (w.rain >= 6) return { icon: 'storm', cond: '强降雨', feel: '湿滑，户外项目受限' };
    if (w.rain >= 2) return { icon: 'rain', cond: '中雨', feel: '需要雨具，步道湿滑' };
    if (w.rain >= 0.4) return { icon: 'drizzle', cond: '小雨 / 阵雨', feel: '建议随身带伞' };
    if (w.vis <= 6) return { icon: 'fog', cond: '多云，能见度一般', feel: '观景效果打折' };
    return { icon: 'cloudsun', cond: '晴到多云', feel: '适宜户外游览' };
  },

  /* ---------- 主入口：回答一个问题，返回 HTML ---------- */
  answer(q, S) {
    const c = this.ctx(S);
    /* 若点名了其它景点，先切换过去再回答（保证口径一致） */
    const named = this.matchSpot(q);
    if (named && named.id !== S.spotId) {
      window.__switchSpot(named.id, { sync: true });   // 同步切换：随后立即按新景点口径作答
      const c2 = this.ctx(S);
      return `已为你切换到 <b>${named.name}</b>（${named.district} · ${named.themeName}主题）。` + this.answerIn(q, S, c2, true);
    }
    return this.answerIn(q, S, c, false);
  },

  answerIn(q, S, c, switched) {
    const it = this.intent(q);
    const zone = this.matchZone(q);
    switch (it) {
      case 'hello': return this.aHello(c);
      case 'trip': return AF.Trip ? AF.Trip.aTrip(S) : this.aFallback(c);
      case 'spot': return this.aSpot(c, q);
      case 'weather': return this.aWeather(c, zone);
      case 'flow': return this.aFlow(c, zone);
      case 'risk': return this.aRisk(c, zone);
      case 'dining': return this.aDining(c);
      case 'plan': return this.aPlan(q, c, S);
      case 'facility': return this.aFacility(c, q);
      case 'recommend': return this.aRecommend(c);
      default: return this.aFallback(c);
    }
  },

  aHello(c) {
    const cfg = AF.CFG;
    return `你好，我是武汉文旅出行顾问，现在为你服务的是 <b>${cfg.name}</b>（${cfg.district}）。当前 <b>${c.time}</b>，园内 <span class="hl">${AF.util.int(c.total)}</span> 人，负载 ${AF.util.pct(c.ratio)}（${c.parkLevel.name}）。<br>你可以直接问我：<ul><li>${cfg.name}介绍一下，有什么好玩的？</li><li>今天天气怎么样，要带伞吗？</li><li>${cfg.zones.filter(z => z.kind === 'spot')[0] ? cfg.zones.filter(z => z.kind === 'spot').sort((a, b) => b.pop - a.pop)[0].name : '核心区'}现在人多吗？</li><li>帮我安排一条 2 小时的行程</li></ul>想换景点？直接说「去东湖」或点顶栏切换器。`;
  },

  aSpot(c, q) {
    const cfg = AF.CFG;
    let s = `<b>${cfg.name}</b> · ${cfg.level}（${cfg.district}）<br>${cfg.intro}<br>`;
    s += `<b>游玩项目</b>：<ul>`;
    cfg.highlights.slice(0, 5).forEach(h => {
      s += `<li><b>${h.name}</b>（约 ${h.dur}${h.indoor ? ' · 室内' : ' · 户外'}）：${h.desc}</li>`;
    });
    s += `</ul>`;
    s += `开放：${cfg.openText}；门票：${cfg.ticket}。<br>`;
    /* 结合实时态势给建议 */
    if (c.hot.length) {
      s += `当前 <span class="warn">${c.hot.slice(0, 2).map(r => r.name).join('、')} 较拥挤</span>，建议错峰或先逛人少的分区。`;
    } else {
      s += `当前园内负载 ${AF.util.pct(c.ratio)}（${c.parkLevel.name}），正是游玩的好时机。`;
    }
    if (c.liveWx) s += ` 高德实时天气：${c.liveWx.weather} ${c.liveWx.temperature}°C。`;
    s += `<br><a class="jump" href="#/spot">查看${cfg.name}详情页 →</a>`;
    return s;
  },

  aWeather(c, zone) {
    let s = '';
    /* 优先展示高德实时天气 */
    if (c.liveWx) {
      s += `${AF.I('cloudsun', 15)} 高德实时（${AF.CFG.name} · ${c.liveWx.reportTime}）：<b>${c.liveWx.temperature}°C · ${c.liveWx.weather}</b>，湿度 ${c.liveWx.humidity}%，${c.liveWx.windDirection}风 ${c.liveWx.windPower}。`;
    }
    const d = this.wxDesc(c.w, c.sev);
    s += `<br>园区仿真推进（${c.time}）：${c.w.temp.toFixed(0)}°C · ${d.cond}，风 ${c.w.wind.toFixed(0)} 级，能见度 ${Math.round(c.w.vis)} km。${d.feel}。`;
    if (c.rainSoon.length) {
      const peak = c.rainSoon.reduce((a, b) => (b.rain > a.rain ? b : a));
      s += `<br><span class="warn">未来数小时有降雨</span>：预计 <b>${peak.h}:00</b> 前后雨强最大 ${peak.rain.toFixed(1)} mm/h，`;
      s += c.sev > 0.5 ? '户外项目将限流，建议优先安排室内点位。' : '建议把户外点位安排在雨前，随身带伞。';
    } else {
      s += '<br>未来 3 小时无明显降雨，适合户外游览。';
    }
    if (zone) {
      s += `<br>你问的 <b>${zone.name}</b> 是${zone.outdoor ? '<span class="warn">户外</span>点位，受降雨影响较大' : '<span class="ok">室内</span>点位，雨天备选佳地'}。`;
    }
    s += `<br><a class="jump" href="#/query">查看逐小时天气 →</a>`;
    return s;
  },

  aFlow(c, zone) {
    if (zone) {
      const r = S_riskRow(c, zone.id);
      const occ = Math.round(r ? r.curr : c.total * 0.05);
      const lv = r ? r.level : c.parkLevel;
      let s = `<b>${zone.name}</b> 当前 <span class="hl">${AF.util.int(occ)}</span> 人，舒适容量 ${AF.util.int(zone.cap)}，负载 <b>${AF.util.pct(r ? r.loadRatio : 0)}</b>（${lv.name}）。`;
      if (r && r.tte) s += `预测 <span class="warn">${r.tte} 分钟后</span>达到峰值 ${AF.util.int(r.peak)} 人。`;
      else if (r) s += `未来 6 小时预测峰值 ${AF.util.int(r.peak)} 人（${AF.util.pct(r.ratio)}），${r.ratio > 1 ? '将超过舒适容量' : '不会超过舒适容量'}。`;
      s += this.flowAdvice(zone, r);
      s += `<br><a class="jump" href="#/query">查看该分区预测曲线 →</a>`;
      return s;
    }
    let s = `<b>${AF.CFG.name}</b> 当前 <span class="hl">${AF.util.int(c.total)}</span> 人（舒适容量 ${AF.util.int(c.capSum)}，负载 ${AF.util.pct(c.ratio)}，整体<b>${c.parkLevel.name}</b>）。`;
    if (c.hot.length) {
      s += `<br><span class="warn">${c.hot.length} 个分区已超舒适容量</span>：${c.hot.slice(0, 3).map(r => `${r.name}（${AF.util.pct(r.loadRatio)}）`).join('、')}。`;
    }
    if (c.calm.length) {
      s += `<br>人最少的去处：${c.calm.map(r => `${r.name} ${AF.util.pct(r.loadRatio)}`).join('、')}。`;
    }
    s += `<br><a class="jump" href="#/query">查看分区负载明细 →</a>`;
    return s;
  },

  flowAdvice(z, r) {
    if (!r) return '';
    if (r.loadRatio > 1.1) return `<br>建议：<span class="warn">此刻错峰</span>，先去周边人少的点位，${r.tte ? '约 ' + r.tte + ' 分钟后' : '稍后'}再回来。`;
    if (r.loadRatio > 0.9) return '<br>建议：人流偏多，体验下降，可稍晚再来或直接前往。';
    return '<br>建议：<span class="ok">现在正是好时机</span>，人流宽松，可直接前往。';
  },

  aRisk(c, zone) {
    if (zone) {
      const r = S_riskRow(c, zone.id);
      if (!r) return `暂时拿不到 ${zone.name} 的风险数据。`;
      let s = `<b>${zone.name}</b> 风险等级 <span class="${r.level.key === 'red' || r.level.key === 'orange' ? 'warn' : 'ok'}">${r.level.name}</span>（指数 ${r.index.toFixed(2)}）。当前负载 ${AF.util.pct(r.loadRatio)}，预测峰值 ${AF.util.pct(r.ratio)}。`;
      if (r.tte) s += `<span class="warn">${r.tte} 分钟后触及舒适容量。</span>`;
      const pol = (window.__S && window.__S.agents.active || []).filter(a => a.target === zone.id || (a.detail || '').includes(zone.name));
      if (pol.length) s += `<br>系统处置中：${pol.map(p => p.title).join('；')}。`;
      s += `<br><a class="jump" href="#/risk">查看风险详情 →</a>`;
      return s;
    }
    if (!c.hot.length && !c.warm.length) {
      return `当前 ${AF.CFG.name} 无拥堵风险，各分区负载均在舒适范围内。最忙的是 <b>${c.worst.name}</b>（${AF.util.pct(c.worst.loadRatio)}），仍属${c.worst.level.name}。放心游玩！<br><a class="jump" href="#/risk">查看风险页 →</a>`;
    }
    let s = `当前需要留意的分区：<ul>`;
    c.hot.concat(c.warm).slice(0, 4).forEach(r => {
      s += `<li><b>${r.name}</b> · <span class="${r.ratio >= 1 ? 'warn' : ''}">${r.level.name}</span> · 负载 ${AF.util.pct(r.loadRatio)}${r.tte ? ` · ${r.tte}′后触顶` : ''}</li>`;
    });
    s += `</ul>`;
    const pol = window.__S && window.__S.agents.active || [];
    if (pol.length) s += `多智能体已启动处置：${pol.slice(0, 2).map(p => p.title).join('；')}。`;
    s += `<br><a class="jump" href="#/risk">查看处置进展 →</a>`;
    return s;
  },

  aDining(c) {
    const b = c.diningBest, w = c.diningWorst;
    if (!b) return `${AF.CFG.name} 暂无餐饮点位数据，可在详情页查看游玩项目。`;
    let s = `现在吃饭，推荐 <b>${b.name}</b>（${b.zoneName}）：仅排队 <span class="ok">${b.wait} 分钟</span>，${b.style}，人均 ¥${b.price}，${b.indoor ? '室内有座' : '户外就餐'}。`;
    if (w && w.wait > 30) s += `<br>避开 <b>${w.name}</b>：排队 <span class="warn">${w.wait} 分钟</span>（${w.queue} 人）。`;
    const sorted = S_diningSorted(c);
    s += `<br>各点排队：${sorted.slice(0, 4).map(d => `${d.name} ${d.wait}′`).join(' · ')}。`;
    s += `<br><a class="jump" href="#/trip">查看餐饮实况与行程 →</a>`;
    return s;
  },

  aPlan(q, c, S) {
    /* 依据提问中的人群词切换画像 */
    let pid = S.personaId;
    if (/孩子|娃|亲子|儿童|宝宝/.test(q)) pid = 'family';
    else if (/老人|父母|爸妈|长辈|银发/.test(q)) pid = 'senior';
    else if (/情侣|约会|对象|女朋友|男朋友/.test(q)) pid = 'youth';
    else if (/团队|跟团|导游|大巴/.test(q)) pid = 'group';
    const persona = AF.CFG.personas.find(p => p.id === pid);

    const plan = AF.Router.itinerary(S.sim, { personaId: pid, budget: extractBudget(q) });
    S.personaId = pid;
    S.touristPlan = plan;
    if (typeof AF.UI !== 'undefined' && AF.UI.onPlanChanged) AF.UI.onPlanChanged(S);

    const gateName = AF.CFG.zoneById[AF.CFG.gateIds[0]].name;
    if (!plan.stops.length) {
      return `现在离闭园太近，已无法安排完整行程。建议直接前往${gateName}方向，途中可在人少的点位稍作停留。`;
    }
    let s = `已按<b>${persona.name}</b>偏好为你规划 <b>${AF.CFG.name}</b> 行程（从 ${c.time} 出发，约 ${Math.round(plan.total / 60 * 10) / 10} 小时）：<ul>`;
    plan.stops.forEach((st, i) => {
      s += `<li><b>${st.name}</b> ${AF.util.hhmm(st.arrive)} 到 · 停 ${st.stay}′ · 排队约 ${st.queue}′${st.load > 0.9 ? ' · <span class="warn">偏挤</span>' : ''}</li>`;
    });
    s += `</ul>全程步行 ${plan.walk}′，累计排队 ${plan.wait}′，${AF.util.hhmm(plan.endAt)} 前返回${gateName}。`;
    if (c.rainSoon.length) s += `<br>提示：${c.rainSoon[0].h}:00 前后有雨，行程已把户外段尽量前置，记得带伞。`;
    if (c.diningBest && c.minute >= 10.5 * 60 && c.minute <= 14 * 60) {
      s += `<br>饭点推荐 <b>${c.diningBest.name}</b>（排队仅 ${c.diningBest.wait}′）。`;
    }
    s += `<br><a class="jump" href="#/trip">打开完整行程页 →</a>`;
    return s;
  },

  aFacility(c, q) {
    const cfg = AF.CFG;
    /* 优先走景点自带的设施问答 */
    for (const qa of (cfg.facilityQA || [])) {
      if (qa.match.test(q)) {
        const zone = this.matchZone(q);
        const r = zone ? S_riskRow(c, zone.id) : null;
        return qa.answer({ facilityLoad: r ? AF.util.pct(r.loadRatio) : '—', roadMain: c.roadMain });
      }
    }
    if (/闭园|关门|几点/.test(q)) {
      const open = AF.util.hhmm(cfg.openMin), close = AF.util.hhmm(cfg.closeMin);
      return `开放时间 ${cfg.openText}。现在是 <b>${c.time}</b>，${c.minute > cfg.closeMin - 90 ? '<span class="warn">临近闭园，请开始向门口方向移动</span>' : '还有 ' + Math.round((cfg.closeMin - c.minute) / 60 * 10) / 10 + ' 小时闭园'}。`;
    }
    if (/停车/.test(q)) {
      const mainRoad = (cfg.gates[0] || {}).road || 'main';
      const sideRoad = (cfg.gates[1] || {}).road || 'side';
      const hIdx = Math.min(cfg.weather[cfg.weather.length - 1].h, Math.floor(c.minute / 60));
      const m = cfg.roads[mainRoad] ? (cfg.roads[mainRoad][hIdx] ?? 0.5) : 0.5;
      const s2 = cfg.roads[sideRoad] ? (cfg.roads[sideRoad][hIdx] ?? 0.4) : 0.4;
      return `主入口道路饱和度 ${AF.util.pct(m)}，次入口 ${AF.util.pct(s2)}。${m > s2 + 0.15 ? '建议走次入口，落客更快' : m < 0.7 ? '停车正常' : '两个入口都偏饱和，建议公共交通'}。`;
    }
    return this.aFallback(c);
  },

  aRecommend(c) {
    /* 只推荐可游览且未封闭的点位：排除门口、默认关闭的备用通道与管控区 */
    const S = window.__S;
    const ok = r => {
      const z = AF.CFG.zoneById[r.id];
      if (!z || z.kind === 'gate' || z.kind === 'trail') return false;
      if (S && S.sim.zoneClosed[r.id]) return false;
      return true;
    };
    const spots = c.calm.filter(ok).filter(r => AF.CFG.zoneById[r.id].kind === 'spot');
    const list = (spots.length ? spots : c.calm.filter(ok)).slice(0, 3);
    if (!list.length) return '当前各点位都在调控中，建议先在室内点位稍作停留，稍后再看。';
    let s = `此刻 ${AF.CFG.name} 人少又值得去的：<ul>`;
    list.forEach(r => {
      const z = AF.CFG.zoneById[r.id];
      s += `<li><b>${z.name}</b> · 负载 ${AF.util.pct(r.loadRatio)} · ${z.desc}</li>`;
    });
    s += `</ul>`;
    if (c.sev > 0.4) s += `正在下雨，优先推荐室内点位。`;
    s += `<br><a class="jump" href="#/trip">生成完整行程 →</a>`;
    return s;
  },

  aFallback(c) {
    return `这个问题我暂时答不上来，不过可以马上告诉你：现在 <b>${c.time}</b>，${AF.CFG.name} 园内 ${AF.util.int(c.total)} 人（${c.parkLevel.name}），${c.hot.length ? `<span class="warn">${c.hot.length} 个分区拥堵</span>` : '无明显拥堵'}，最长餐饮排队 ${c.diningWorst ? c.diningWorst.wait + ' 分钟' : '—'}。<br>试试问我：「${AF.CFG.name}有什么好玩的」「今天天气怎么样」「哪里不用排队」「帮我安排下午的行程」。<br><a class="jump" href="#/spot">看看景点详情 →</a>`;
  }
};

/* ---------- 小工具 ---------- */
function S_riskRow(c, zoneId) {
  const S = window.__S;
  if (S && S.risk) return S.risk.rows.find(r => r.id === zoneId) || null;
  return null;
}
function S_diningSorted(c) {
  const S = window.__S;
  return S && S.dining ? S.dining.slice().sort((a, b) => a.wait - b.wait) : [];
}
function extractBudget(q) {
  const m = q.match(/(\d+(?:\.\d+)?)\s*(小时|个小时|h|H)/);
  if (m) return Math.min(420, Math.max(60, Math.round(parseFloat(m[1]) * 60)));
  const m2 = q.match(/(半天|一天|一整天)/);
  if (m2) return m2[1] === '半天' ? 240 : 420;
  return 240;
}
