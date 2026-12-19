/* ============================================================
 * trip.js — 真实时钟出行分析（半小时粒度时段表 + 出行可行性判断）
 * ------------------------------------------------------------
 * 背景：园区仿真/演示时间轴从开园时刻推进，与用户打开页面的真实
 * 时钟并不一致；旧的小时条按"演示时钟"展示，导致"天气与时间对应
 * 不准确"。本模块一律以 **真实本地时钟（new Date()）** 为基准：
 *   1) halfHourSlots()：从现在所在半小时起、到闭园为止，每 30 分钟
 *      一格，给出 天气（小时预报插值，当前格优先高德实况）/
 *      人流量（到达模型 + 前瞻预测）/ 风险等级 / 环比趋势；
 *   2) tripAdvice()：综合 天气、人流、安全风险、开放时段、返程余量
 *      与用户当前位置到景点的估算车程，给出 是否建议出行、
 *      建议出发时间、主要注意事项。
 * 数据口径全部复用既有引擎（interpWeather / arrivalsAt / Risk.level /
 * Sim.forecast），不引入第二套标定。
 * ============================================================ */
(function () {
  const SLOT = 30;                       // 时段粒度：分钟
  const p2 = n => String(n).padStart(2, '0');
  const hhmm = m => `${p2(Math.floor(m / 60) % 24)}:${p2(m % 60)}`;

  /* 真实时钟 → 当日分钟数 */
  function realMinute(d) { d = d || new Date(); return d.getHours() * 60 + d.getMinutes(); }

  /* 趋势箭头：与上一时段比较 */
  function trend(cur, prev) {
    if (prev == null) return { sym: '·', txt: '持平', cls: '' };
    const d = cur - prev;
    if (d > prev * 0.06 + 80) return { sym: '↑', txt: '上升', cls: 'up' };
    if (d < -(prev * 0.06 + 80)) return { sym: '↓', txt: '回落', cls: 'down' };
    return { sym: '→', txt: '平稳', cls: '' };
  }

  /* ---------- 半小时时段表 ----------
   * 返回 { nowMin, slots: [{ start, end, label, isNow, wx, cond, icon,
   *          occ, occTxt, level, trend, src }], note } */
  function halfHourSlots(S) {
    const cfg = AF.CFG;
    const nowMin = realMinute();
    const start = Math.floor(nowMin / SLOT) * SLOT;          // 当前半小时起点
    const end = Math.min(cfg.closeMin, 24 * 60);
    const slots = [];
    const fc = S.fc;                                          // 前瞻预测（15min 步长）
    const fcIdx = m => {                                      // 时刻 → 前瞻序列下标
      if (!fc || !fc.ticks || !fc.ticks.length) return -1;
      for (let i = 0; i < fc.ticks.length; i++) if (fc.ticks[i] >= m) return i;
      return fc.ticks.length - 1;
    };
    const svc = AF.AMapSvc;
    const liveWx = svc && svc.getSpotWeather ? svc.getSpotWeather(cfg.adcode) : null;

    let prevOcc = null;
    for (let m = start; m < end; m += SLOT) {
      const midMin = m + SLOT / 2;
      /* 天气：小时预报线性插值到半小时；"现在"格优先高德实况温度 */
      const w = AF.interpWeather(midMin);
      let cond, icon, src = '预报';
      if (m === start && liveWx && !liveWx._sim) {
        cond = liveWx.weather; icon = AF.Advisor.wxDesc(w).icon; src = '高德实况';
      } else {
        const d = AF.Advisor.wxDesc(w); cond = d.cond; icon = d.icon;
      }
      /* 人流量：未来用前瞻中位数全园合计；已过期/无前瞻则用到达模型估算 */
      let occ = null, occSrc = '预测';
      const fi = fcIdx(m + SLOT);
      if (m >= S.sim.minute - SLOT && fi >= 0 && fc.zones) {
        occ = cfg.zones.reduce((s, z) => s + (fc.zones[z.id] ? (fc.zones[z.id][fi] || 0) : 0), 0);
      } else if (m >= nowMin) {
        /* 超出前瞻范围：按到达-离园粗估（到达累计 − 当前在园外流） */
        occ = null; occSrc = '—';
      }
      if (occ == null) {
        /* 无前瞻覆盖：用到达率 × 平均停留粗估相对热度（仅趋势参考） */
        const perH = AF.arrivalsAt(midMin, AF.roadSatAt(midMin, 'main')) * 4;
        occ = Math.round(perH * 1.6); occSrc = '估算';
      }
      const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
      const level = AF.Risk.level(occ / capSum);
      slots.push({
        start: m, end: m + SLOT, label: hhmm(m), isNow: m === start,
        wx: w, cond, icon, src,
        occ: Math.round(occ), occSrc,
        level, tr: trend(occ, prevOcc)
      });
      prevOcc = occ;
    }
    return { nowMin, slots };
  }

  /* ---------- 当前位置 → 景点 估算车程（分钟） ----------
   * 有定位/手动坐标：球面距离 × 城市路网曲折系数 1.35 ÷ 均速 28km/h；
   * 无坐标：按市内典型通勤 40 分钟估算并标注。 */
  function travelMinutes(S) {
    const svc = AF.AMapSvc;
    const cache = svc && svc._cache;
    const loc = cache && cache.location ? cache.location : null;
    if (!loc) return { min: 40, note: '未获取到你的位置，按市内典型通勤 40 分钟估算（可在「天气与客流」页授权定位或填手动坐标）' };
    const R = 6371, dLat = (AF.CFG.lat - loc.lat) * Math.PI / 180, dLng = (AF.CFG.lng - loc.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(loc.lat * Math.PI / 180) * Math.cos(AF.CFG.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    const km = 2 * R * Math.asin(Math.sqrt(a)) * 1.35;
    return { min: Math.max(8, Math.round(km / 28 * 60)), km: Math.round(km * 10) / 10, note: `按你当前位置直线约 ${Math.round(km / 1.35)} km、车程约 ${Math.max(8, Math.round(km / 28 * 60))} 分钟估算` };
  }

  /* ---------- 出行建议 ----------
   * 返回 { verdict, verdictCls, depart, departTxt, reasons[], notes[], slotsRef } */
  function tripAdvice(S) {
    const cfg = AF.CFG;
    const { nowMin, slots } = halfHourSlots(S);
    const travel = travelMinutes(S);
    const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
    const liveWx = AF.AMapSvc.getSpotWeather(cfg.adcode);
    const nowW = liveWx && !liveWx._sim
      ? { temp: liveWx.temperature, rain: AF.interpWeather(nowMin).rain, wind: 3, vis: 10 }
      : AF.interpWeather(nowMin);

    const reasons = [], notes = [];
    /* 1) 开放时段 */
    const arriveIfNow = nowMin + travel.min;
    const stayIfNow = cfg.closeMin - arriveIfNow;
    if (nowMin >= cfg.closeMin - 30) {
      return {
        verdict: '不建议现在出行', verdictCls: 'err', travel,
        depart: null, departTxt: '今日已临近/超过闭园时间',
        reasons: [`当前 ${hhmm(nowMin)}，${cfg.name} ${cfg.openText}，现已闭园或即将清场。`],
        notes: ['可明早开园后前往；开园首小时人流最少、体验最好。'],
        slotsRef: { nowMin, slots }
      };
    }
    if (stayIfNow < 60) {
      reasons.push(`现在出发约 ${hhmm(arriveIfNow)} 到园，距闭园仅 ${stayIfNow} 分钟，游玩时间不足。`);
    }

    /* 2) 逐时段打分：人流负载 + 天气惩罚 + 在园余量 */
    let best = null;
    slots.forEach(sl => {
      const arrive = sl.start + travel.min;                  // 该时段出发→到园时刻
      if (arrive > cfg.closeMin - 45) return;                // 到园太晚，不候选
      const stay = cfg.closeMin - arrive;                    // 可游玩时长
      const load = sl.occ / capSum;
      let score = 100 - Math.max(0, load - 0.55) * 130;       // 人流：负载越低越好
      score -= Math.min(40, sl.wx.rain * 9);                 // 降雨惩罚
      if (sl.wx.wind >= 6) score -= 12;
      if (sl.level.key === 'red') score -= 25;
      else if (sl.level.key === 'orange') score -= 12;
      score += Math.min(15, (stay - 90) / 20);               // 余量奖励
      if (sl.isNow) score += 4;                              // 即刻可出发微加分
      if (!best || score > best.score) best = { sl, score, arrive, stay };
    });

    /* 3) 结论 */
    const cur = slots[0];
    const curLoad = cur.occ / capSum;
    let verdict, verdictCls;
    const rainNow = nowW.rain >= 2;
    if (rainNow && curLoad > 0.9) { verdict = '建议改期或延后出发'; verdictCls = 'err'; }
    else if (rainNow) { verdict = '可以出行，需备雨具并优先室内点位'; verdictCls = 'warn'; }
    else if (curLoad > 1.05 || cur.level.key === 'red') { verdict = '建议错峰出行'; verdictCls = 'warn'; }
    else if (best && best.sl !== cur && best.score > 100 - Math.max(0, curLoad - 0.55) * 130 + 14) {
      verdict = '可以出行，但稍后出发体验更好'; verdictCls = 'warn';
    } else { verdict = '建议出行'; verdictCls = 'ok'; }

    /* 4) 建议出发时间 */
    let departTxt;
    if (best && (verdictCls !== 'ok' || best.sl.isNow)) {
      departTxt = best.sl.isNow ? `现在（${hhmm(nowMin)}）即可出发` : `${best.sl.label} 前后出发（约 ${hhmm(best.arrive)} 到园）`;
    } else if (best) {
      departTxt = best.sl.isNow ? `现在（${hhmm(nowMin)}）即可出发` : `${best.sl.label} 前后出发（约 ${hhmm(best.arrive)} 到园）`;
    } else {
      departTxt = '今日剩余开放时段不足，建议明日前往';
    }

    /* 5) 理由与注意事项 */
    reasons.push(`人流：${cur.label} 时段全园约 ${AF.util.int(cur.occ)} 人（舒适容量 ${AF.util.int(capSum)}），等级 ${cur.level.name}，趋势${cur.tr.txt}。`);
    const dNow = AF.Advisor.wxDesc(nowW);
    reasons.push(`天气：当前${liveWx && !liveWx._sim ? '（高德实况）' : ''}${nowW.temp.toFixed(0)}°C · ${liveWx && !liveWx._sim ? liveWx.weather : dNow.cond}；${rainSoonText(slots)}`);
    reasons.push(travel.note + '。');
    if (best && !best.sl.isNow) reasons.push(`对比各半小时时段，${best.sl.label} 出发综合最优：到园时负载约 ${AF.util.pct(best.sl.occ / capSum)}（${best.sl.level.name}）、降雨 ${best.sl.wx.rain.toFixed(1)} mm/h。`);

    if (nowW.rain >= 0.4) notes.push('带伞/雨衣；降雨时段户外项目可能限流，优先安排室内展馆。');
    const rainSlot = slots.find(s => s.wx.rain >= 2);
    if (rainSlot) notes.push(`${rainSlot.label} 起雨强增大（${rainSlot.wx.rain.toFixed(1)} mm/h），尽量把户外点位安排在雨前。`);
    if (cur.level.key === 'orange' || cur.level.key === 'red') notes.push(`当前${cur.level.name}：热门分区可能排队/限流，入园后先看分区负载图错峰游览。`);
    if (nowW.wind >= 6) notes.push('风力较大，江边/高处观景注意安全，避免长时间停留。');
    if (stayIfNow < 120 && stayIfNow >= 60) notes.push(`今日剩余可游玩约 ${Math.round(stayIfNow / 30) * 30} 分钟，建议直奔核心点位（${(cfg.highlights[0] || {}).name || '主展馆'}）。`);
    notes.push(`${cfg.openText}；闭园前 30 分钟停止入园，请预留返程时间。`);

    return { verdict, verdictCls, travel, depart: best ? best.sl.start : null, departTxt, reasons, notes, slotsRef: { nowMin, slots } };
  }

  function rainSoonText(slots) {
    const r = slots.find(s => s.wx.rain >= 2);
    return r ? `预计 ${r.label} 起有较明显降雨（最大 ${Math.max(...slots.map(s => s.wx.rain)).toFixed(1)} mm/h）` : '未来数小时无明显降雨';
  }

  /* ---------- 渲染：详情页「出行分析」面板 ---------- */
  function renderTripPanel(S) {
    const host = document.getElementById('tripAnalysis');
    if (!host) return;
    const adv = tripAdvice(S);
    const cfg = AF.CFG;
    const { nowMin, slots } = adv.slotsRef;
    const U = AF.util;
    const rows = slots.map(sl => `
      <tr class="${sl.isNow ? 'now' : ''}">
        <td class="ta-t">${sl.isNow ? '现在 ' : ''}${sl.label}–${hhmm(sl.end)}</td>
        <td><span class="ta-wx">${AF.I(sl.icon, 13)} ${sl.cond}${sl.wx.rain >= 0.4 ? ` ${sl.wx.rain.toFixed(1)}mm` : ''}</span><i class="ta-src">${sl.src}</i></td>
        <td class="ta-n">${U.int(sl.occ)}<i class="ta-src">${sl.occSrc}</i></td>
        <td><span class="ta-lv" style="color:${sl.level.color};border-color:${sl.level.color}55;background:${sl.level.color}14">${sl.level.name}</span></td>
        <td class="ta-tr ${sl.tr.cls}">${sl.tr.sym} ${sl.tr.txt}</td>
      </tr>`).join('');
    host.innerHTML = `
      <div class="ta-head">
        <span class="tag ${adv.verdictCls === 'ok' ? 'live' : adv.verdictCls === 'warn' ? 'warn' : 'err'}">${adv.verdict}</span>
        <span class="ta-dep">建议出发：<b>${adv.departTxt}</b></span>
        <span class="ta-src">基准时间 ${hhmm(nowMin)}（本机时钟）</span>
      </div>
      ${slots.length ? `<div class="ta-wrap"><table class="ta-tb">
        <thead><tr><th>时段</th><th>天气</th><th>预计人流量</th><th>风险等级</th><th>趋势</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>` : `<p class="empty">今日开放时段已结束（${cfg.openText}），暂无可分析的半小时时段；明早开园后首小时人流最少、体验最好。</p>`}
      <div class="ta-why">
        <b>判断依据</b>
        <ul>${adv.reasons.map(r => `<li>${r}</li>`).join('')}</ul>
        <b>主要注意事项</b>
        <ul>${adv.notes.map(r => `<li>${r}</li>`).join('')}</ul>
      </div>`;
  }

  /* ---------- 顾问意图：出行可行性 ---------- */
  function aTrip(S) {
    const adv = tripAdvice(S);
    const { slots } = adv.slotsRef;
    let s = `<b>${AF.CFG.name}</b> 出行分析（按本机时间 ${hhmm(adv.slotsRef.nowMin)}、半小时粒度）：<br>`;
    s += `结论：<span class="${adv.verdictCls === 'ok' ? 'ok' : 'warn'}">${adv.verdict}</span>；建议出发：<b>${adv.departTxt}</b>。`;
    if (slots.length) s += `<br>未来时段概览：${slots.slice(0, 4).map(sl => `${sl.label} ${sl.cond}/${sl.wx.temp.toFixed(0)}° · 约${AF.util.int(sl.occ)}人 · ${sl.level.name}`).join('；')}。`;
    s += `<br>依据：${adv.reasons.join(' ')}`;
    s += `<br>注意：${adv.notes.slice(0, 3).join(' ')}`;
    s += `<br><a class="jump" href="#/spot">查看半小时时段表 →</a>`;
    return s;
  }

  AF.Trip = { halfHourSlots, tripAdvice, renderTripPanel, aTrip, realMinute, hhmm };
})();
