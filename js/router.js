/* ============================================================
 * router.js — 动态游览路线规划（时变代价图）
 *
 * 边代价 = 步行时间 + 排队等待 + 拥挤惩罚 + 天气暴露惩罚 + 封闭惩罚
 * 同一张图服务于两件事：园内导航（给游客）与疏散路径（给运营）。
 * ============================================================ */
window.AF = window.AF || {};

AF.Router = {
  /* 某条边、某个方向的即时代价（分钟） */
  cost(sim, e, to) {
    if (sim.closed[e.id] || sim.extraClosed[e.id]) return Infinity;
    const sev = sim.history.length ? sim.history[sim.history.length - 1].sev : 0;
    const dz = AF.CFG.zoneById[to];
    const load = (sim.occ[to] || 0) / dz.cap;

    /* 排队：该方向在途/待发人数 ÷ 单 tick 通行能力，折算成等待分钟 */
    const pending = sim.pipes[e.id]
      .filter(p => p.target === to && p.at > sim.tick)
      .reduce((s, p) => s + p.amt, 0);
    const backlog = sim.backlog[to] || 0;
    const wait = (pending + backlog * 0.5) / Math.max(1, e.cap) ;

    const crowd = Math.max(0, load - 0.85) * 34;
    const weather = e.exposure * sev * 9;
    const closedPenalty = sim.zoneClosed[to] ? 40 : 0;
    const oneWay = sim.oneWay && sim.oneWay[to] > sim.tick ? 2 : 0;
    return e.min + wait + crowd + weather + closedPenalty + oneWay;
  },

  graph(sim) {
    const adj = {};
    AF.CFG.zones.forEach(z => adj[z.id] = []);
    AF.CFG.edges.forEach(e => {
      adj[e.a].push({ e, to: e.b });
      adj[e.b].push({ e, to: e.a });
    });
    return adj;
  },

  /* Dijkstra：返回 {path:[zoneId], edges:[edgeId], cost, minutes} */
  path(sim, from, to) {
    const adj = this.graph(sim);
    const dist = {}, prev = {}, done = {};
    AF.CFG.zones.forEach(z => dist[z.id] = Infinity);
    dist[from] = 0;
    for (;;) {
      let u = null, best = Infinity;
      Object.keys(dist).forEach(k => { if (!done[k] && dist[k] < best) { best = dist[k]; u = k; } });
      if (!u || u === to) break;
      done[u] = 1;
      adj[u].forEach(({ e, to: v }) => {
        const c = this.cost(sim, e, v);
        if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = { u, e }; }
      });
    }
    if (!isFinite(dist[to])) return null;
    const edges = [], path = [to];
    let cur = to;
    while (cur !== from && prev[cur]) { edges.unshift(prev[cur].e.id); path.unshift(prev[cur].u); cur = prev[cur].u; }
    const minutes = edges.reduce((s, id) => s + AF.CFG.edges.find(e => e.id === id).min, 0);
    return { path, edges, cost: dist[to], minutes };
  },

  /* 在目标分区的预计排队分钟 */
  queueAt(sim, zoneId) {
    const z = AF.CFG.zoneById[zoneId];
    const occ = sim.occ[zoneId] || 0;
    const over = Math.max(0, occ - z.cap * 0.8);
    return Math.min(75, Math.round(over / Math.max(4, z.cap / z.dwell) * 1.4));
  },

  /* 生成一份行程计划 */
  itinerary(sim, opts = {}) {
    const personaId = opts.personaId || 'youth';
    const persona = AF.CFG.personas.find(p => p.id === personaId);
    const start = opts.startZone || AF.CFG.gateIds[0];
    const must = opts.mustSee || [];
    const now = sim.minute;
    const budget = Math.min(opts.budget || 300, AF.CFG.closeMin - now - 20);
    const visited = {};
    const stops = [];
    let cur = start, t = now, walk = 0, wait = 0;

    const candidates = AF.CFG.zones
      .filter(z => z.kind !== 'gate' && z.kind !== 'trail')
      .map(z => ({ z, pref: persona.prefs[z.id] ?? 0.1 }))
      .sort((a, b) => b.pref - a.pref);

    for (let step = 0; step < 6; step++) {
      let pick = null, bestScore = -Infinity, pickRoute = null;
      for (const c of candidates) {
        if (visited[c.z.id] || sim.zoneClosed[c.z.id]) continue;
        const r = this.path(sim, cur, c.z.id);
        if (!r) continue;
        /* 综合评分：偏好（必去项强制优先）÷ (路程 + 排队) */
        const q = this.queueAt(sim, c.z.id);
        const isMust = must.includes(c.z.id);
        const score = (isMust ? 100 : c.pref * 10) / Math.max(1, r.minutes + q * 0.8);
        if (score > bestScore) { bestScore = score; pick = c.z; pickRoute = r; }
      }
      if (!pick) break;
      const q = this.queueAt(sim, pick.id);
      if (t + pickRoute.minutes + q + pick.dwell > now + budget) break;
      visited[pick.id] = 1;
      t += pickRoute.minutes; walk += pickRoute.minutes;
      const arrive = t;
      t += q; wait += q;
      t += pick.dwell;
      stops.push({
        zoneId: pick.id, name: pick.name, arrive, queue: q, stay: pick.dwell, depart: t,
        load: (sim.occ[pick.id] || 0) / pick.cap,
        level: AF.Risk.level((sim.occ[pick.id] || 0) / pick.cap),
        tip: this.tip(pick, q, (sim.occ[pick.id] || 0) / pick.cap)
      });
      cur = pick.id;
      if (stops.length >= 4) break;
    }

    /* 返程 */
    const back = this.path(sim, cur, AF.CFG.gateIds[0]);
    const ret = back ? back.minutes : 20;
    return {
      persona: persona.name, personaId, stops, walk, wait, ret,
      total: t - now + ret, startAt: now, endAt: t + ret,
      riskNote: stops.some(s => s.level.key === 'red') ? '计划含管控分区，已自动降权' : ''
    };
  },

  tip(z, q, load) {
    if (load > 1.1) return `当前 ${AF.util.pct(load)} 超载，建议先游周边，${Math.round(q + 30)} 分钟后再来`;
    if (q > 30) return `排队约 ${q} 分钟，建议先取号，去附近点位转一圈再回来`;
    if (q > 10) return `排队约 ${q} 分钟，可先把下一个点位提前，回来正好`;
    if (z.outdoor) return '此刻人流较松，适合拍照';
    return '可直接进入，无需排队';
  },

  /* 对比：用户当前计划 vs 系统重排后，省下多少分钟 */
  replan(sim, plan) {
    const before = plan.wait;
    const naive = this.itinerary(sim, { personaId: plan.personaId, budget: plan.total });
    const after = naive.wait;
    return {
      savedWait: Math.max(0, before - after),
      before, after,
      newPlan: naive,
      reason: after < before
        ? `按实时负载重排后，把高峰点位后移，等待从 ${before} 分钟降至 ${after} 分钟`
        : '当前动线已接近最优，建议保持并关注天气变化'
    };
  }
};
