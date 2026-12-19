/* ============================================================
 * model.js — 数据融合 + 客流流仿真 + 前瞻预测 + 风险识别
 *
 * 设计要点：
 * 1) 用「节点滞留 + 边容量队列」的可解释流模型代替黑箱 LSTM，
 *    同一套引擎既演进现状(twin)又能前推预测(forecast)与策略试跑(what-if)。
 * 2) 天气/道路/画像作为修正因子进入模型，而非事后调参。
 * ============================================================ */
window.AF = window.AF || {};

/* ---------------- 工具 ---------------- */
AF.util = {
  clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  rng(seed) {                       // mulberry32：可复现伪随机
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  hhmm(min) {
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  },
  int: n => Math.round(n).toLocaleString('zh-CN'),
  sgn: n => (n > 0 ? '+' : '') + Math.round(n),
  pct: n => (n * 100).toFixed(1) + '%'
};

/* 小时级天气 → 15min 时间片线性插值 */
AF.interpWeather = function (minute) {
  const W = AF.CFG.weather, h0 = Math.floor(minute / 60), h1 = Math.min(W[W.length - 1].h, h0 + 1);
  const w0 = W.find(w => w.h === h0) || W[W.length - 1];
  const w1 = W.find(w => w.h === h1) || w0;
  const t = Math.min(1, Math.max(0, (minute - h0 * 60) / 60));
  return {
    temp: AF.util.lerp(w0.temp, w1.temp, t),
    rain: AF.util.lerp(w0.rain, w1.rain, t),
    wind: AF.util.lerp(w0.wind, w1.wind, t),
    vis: AF.util.lerp(w0.vis, w1.vis, t)
  };
};

/* 天气恶劣度 0~1：雨强占七成，风速占三成 */
AF.weatherSeverity = w => AF.util.clamp(w.rain / 10 * 0.7 + w.wind / 16 * 0.3, 0, 1);

/* 入园到达：小时曲线 → 时间片切片；道路饱和度越高，到达越受阻 */
AF.arrivalsAt = function (minute, roadSat) {
  const A = AF.CFG.arrivals, h = Math.floor(minute / 60), h1 = h + 1;
  const a0 = A[h] ?? 0, a1 = A[h1] ?? 0;
  const frac = (minute % 60) / 60;
  const perHour = AF.util.lerp(a0, a1, frac) * (AF.CFG.dayFactor || 1);
  const roadFactor = roadSat > 0.85 ? AF.util.clamp(1 - (roadSat - 0.85) * 1.4, 0.55, 1) : 1;
  return perHour / 4 * roadFactor;   // 4 个 15min 片
};

AF.roadSatAt = function (minute, side) {
  const R = AF.CFG.roads[side], h = Math.floor(minute / 60), h1 = h + 1;
  const r0 = R[h] ?? 0.2, r1 = R[h1] ?? 0.15;
  return AF.util.lerp(r0, r1, (minute % 60) / 60);
};

/* 画像混合偏好：把不同人群对分区的偏好加权成一个总吸引力 */
AF.prefWeight = function (zoneId) {
  let s = 0;
  AF.CFG.personas.forEach(p => { s += p.share * (p.prefs[zoneId] ?? 0.1); });
  return AF.util.clamp(s, 0.05, 1);
};

/* 可达吸引力：去某分区，往往是为了它背后的目的地（如索道下站 → 山顶）。
 * 1 跳看自身，2 跳看邻域最大值，避免"中转节点被低估"导致瓶颈消失。 */
AF._reachCache = null;
AF.reachAttr = function (zoneId) {
  if (!AF._reachCache) {
    AF._reachCache = {};
    const adj = {};
    AF.CFG.zones.forEach(z => adj[z.id] = []);
    AF.CFG.edges.forEach(e => { adj[e.a].push(e.b); adj[e.b].push(e.a); });
    AF.CFG.zones.forEach(z => {
      const near = Math.max(...adj[z.id].map(n => AF.prefWeight(n)), 0);
      AF._reachCache[z.id] = AF.util.clamp(AF.prefWeight(z.id) + 0.55 * near, 0.05, 1.1);
    });
  }
  return AF._reachCache[zoneId];
};

/* ============================================================
 * 仿真引擎
 * ============================================================ */
AF.Sim = class {
  constructor(seed = 20261127) {
    this.seed = seed;
    this.rand = AF.util.rng(seed);
    this.reset();
  }

  reset() {
    this.tick = 0;
    this.minute = AF.CFG.openMin;
    this.occ = {}; this.backlog = {};
    AF.CFG.zones.forEach(z => { this.occ[z.id] = 0; this.backlog[z.id] = 0; });
    this.pipes = {};                         // edgeId -> [{amt, at, target, route, idx}]
    AF.CFG.edges.forEach(e => { this.pipes[e.id] = []; });
    this.closed = {};                        // 关闭的边
    AF.CFG.edges.forEach(e => { this.closed[e.id] = !!e.defaultClosed; });
    this.zoneClosed = {};                    // 封闭入口的分区（硬管控）
    this.totalIn = 0; this.totalOut = 0;
    this.arrivalRing = [];                   // 每 tick 入园量，用于出园需求反推
    this.personMin = 0;                      // 人·分钟（在途）
    this.history = [];                       // 每 tick 快照
    this.predLog = [];                       // 预测留档，用于在线 MAPE
    this.alertLog = [];
    this.policyLog = [];
    this.extraClosed = {};                   // 事件导致临时关闭
  }

  /* ---- 环境量 ---- */
  env(slack = 0) {
    const minute = this.minute + slack * AF.CFG.tick;
    const cap = AF.CFG.closeMin;
    const w = AF.interpWeather(Math.min(minute, cap));
    const sats = {};
    AF.CFG.gates.forEach(g => { sats[g.id] = AF.roadSatAt(Math.min(minute, cap), g.road || 'main'); });
    return { minute, weather: w, sev: AF.weatherSeverity(w), sats };
  }

  edgeById(id) { return AF.CFG.edges.find(e => e.id === id); }
  isOpen(e) { return !this.closed[e.id] && !this.extraClosed[e.id]; }

  adjacency() {
    const adj = {};
    AF.CFG.zones.forEach(z => adj[z.id] = []);
    AF.CFG.edges.forEach(e => {
      adj[e.a].push({ e, to: e.b });
      adj[e.b].push({ e, to: e.a });
    });
    return adj;
  }

  /* ---- 出园路线：静态最短路（按通行时间），每人按此逐边推进 ---- */
  routeToGate(from) {
    if (this._routeCache && this._routeCache[from]) return this._routeCache[from];
    this._routeCache = this._routeCache || {};
    const adj = this.adjacency(), gates = AF.CFG.gateIds;
    const dist = {}, prev = {};
    AF.CFG.zones.forEach(z => { dist[z.id] = Infinity; prev[z.id] = null; });
    dist[from] = 0;
    const pq = [[0, from]];
    while (pq.length) {
      pq.sort((x, y) => x[0] - y[0]);
      const [d, u] = pq.shift();
      if (d > dist[u]) continue;
      adj[u].forEach(({ e, to }) => {
        const nd = d + e.min * (e.mode === 'cable' ? 1 : 1);
        if (nd < dist[to]) { dist[to] = nd; prev[to] = { u, e }; pq.push([nd, to]); }
      });
    }
    let best = null, bestD = Infinity;
    gates.forEach(g => { if (dist[g] < bestD) { bestD = dist[g]; best = g; } });
    const path = [];
    let cur = best;
    while (cur && cur !== from) { const p = prev[cur]; path.unshift(p.e.id); cur = p.u; }
    const route = { gate: best, edges: path, min: bestD };
    this._routeCache[from] = route;
    return route;
  }

  /* ---- 出园需求：按「停留时长分布」从历史到达量反推（人流守恒） ----
   * 真实游客不是恰好 5 小时后离园，而是 2~7 小时散开。用分层权重比单一
   * 停留时长更贴近实际，也让"下午出园高峰"自然浮现。
   */
  departureDue(occSum, sev) {
    const W = [
      [8, .06], [10, .09], [12, .11], [14, .13], [16, .14], [18, .14],
      [20, .12], [22, .09], [24, .06], [26, .04], [28, .02]
    ];
    let due = 0;
    for (const [lag, w] of W) {
      const idx = this.tick - lag;
      if (idx >= 0) due += (this.arrivalRing[idx] || 0) * w;
    }
    due *= (1 + sev * 0.35);                // 降雨加速离园
    const capSum = AF.CFG.zones.reduce((s, z) => s + z.cap, 0);
    if (occSum > capSum * 0.9) due += (occSum - capSum * 0.9) * 0.18;   // 超载强制疏散
    if (this.minute >= AF.CFG.closeMin) due = occSum * 0.5;             // 闭园清场
    return due;
  }

  /* ---- 推进一个时间片 ---- */
  step() {
    const dt = AF.CFG.tick;
    const E = this.env();
    this.tick++;
    this.minute += dt;
    const minute = this.minute;
    const sev = E.sev;

    /* 1) 送达在途客流 */
    AF.CFG.edges.forEach(e => {
      const keep = [];
      this.pipes[e.id].forEach(pk => {
        if (pk.at > this.tick) { keep.push(pk); return; }
        if (pk.target === 'exit') {
          this.totalOut += pk.amt;
          if (pk.route) {                       // 出园中转：继续走下一段
            const idx = pk.idx + 1;
            if (idx < pk.route.length) {
              this.enqueue(pk.route[idx], { amt: pk.amt, target: 'exit', route: pk.route, idx, at: this.tick + this.walkTicks(this.edgeById(pk.route[idx])) });
            }
          }
        } else {
          this.occ[pk.target] = (this.occ[pk.target] || 0) + pk.amt;
          if (pk.route) {
            const idx = pk.idx + 1;
            if (idx < pk.route.length) {
              this.enqueue(pk.route[idx], { amt: pk.amt, target: 'exit', route: pk.route, idx, at: this.tick + this.walkTicks(this.edgeById(pk.route[idx])) });
            }
          }
        }
      });
      this.pipes[e.id] = keep;
    });

    /* 2) 入园到达：按各门 share 分配到对应道路饱和度，可被事件改写 */
    const mult = this.mults || 1;
    /* 真实到达由「趋势 + 随机抖动 + 大巴脉冲」构成。预测模型只能预估趋势与
     * 脉冲期望，无法预知具体哪一分钟来几辆大巴——这正是 MAPE 不为 0 的来源。 */
    const noise = this.noiseOn === false ? 1 : (1 + (this.rand() - 0.5) * 0.08);
    const pulse = this.noiseOn === false ? 0 : (this.rand() < 0.20 ? (100 + this.rand() * 260) : 0);
    const ef = this.entryFactor || {};
    AF.CFG.gates.forEach(g => {
      const sat = AF.roadSatAt(minute, g.road || 'main');
      let inG = AF.arrivalsAt(minute, sat) * g.share * mult * noise + pulse * g.share;
      if (this.surge && this.surge.until > this.tick) inG *= (g.share >= 0.5 ? 1.6 : 1.2);
      const eff = ef[g.id];
      if (eff && eff.t > this.tick) inG *= eff.f;    // 入口限流策略生效
      this.occ[g.id] = (this.occ[g.id] || 0) + inG;
      this.totalIn += inG;
      this.arrivalRing[this.tick] = (this.arrivalRing[this.tick] || 0) + inG;
    });
    /* 门区人数已计入；arrivalRing 供数小时后反推出园需求 */

    /* 3) 居住客流：漫游迁移 + 出园迁移（按方向记录需求） */
    const adj = this.adjacency();
    const dirDemand = {};                    // `${edgeId}|${toZoneId}` -> 人数
    const occSum = AF.CFG.zones.reduce((s, z) => s + this.occ[z.id], 0);
    const depTotal = this.departureDue(occSum, sev);
    const depRatio = occSum > 1 ? Math.min(0.8, depTotal / occSum) : 0;

    AF.CFG.zones.forEach(z => {
      const occ = this.occ[z.id];
      this.backlog[z.id] = 0;
      if (occ <= 0.01) return;

      const p0 = AF.CFG.personas.reduce((s, p) => s + p.share * p.dwellMod, 0);
      const dwellEff = z.dwell * p0 * (z.outdoor ? (1 - sev * 0.45) : (1 + sev * 0.35));
      const leaveProb = 1 - Math.exp(-dt / Math.max(6, dwellEff));

      const exitAmt = occ * depRatio;                  // 出园
      const roamAmt = occ * leaveProb * 0.72;          // 园内漫游

      /* 3a) 出园流：沿静态最短路径逐段推进，与漫游共享边容量 */
      if (exitAmt > 0.5 && z.kind !== 'gate') {
        const rt = this.routeToGate(z.id);
        if (rt.edges.length) {
          const e0 = this.edgeById(rt.edges[0]);
          const to = e0.a === z.id ? e0.b : e0.a;
          if (this.isOpen(e0)) {
            const share = Math.min(exitAmt, e0.cap * dt * 0.45);
            const key = e0.id + '|' + to;
            dirDemand[key] = (dirDemand[key] || 0) + share;
            this.occ[z.id] -= share;
            this.backlog[z.id] += exitAmt - share;
          } else {
            this.backlog[z.id] += exitAmt;
          }
        }
      } else if (z.kind === 'gate') {
        /* 门口离园：从门口直接消解，不再占用园内道路 */
        const out = Math.min(occ, exitAmt * 1.2);
        this.occ[z.id] -= out; this.totalOut += out;
      }

      /* 3b) 园内迁移：可达吸引力 × 天气可用度 ÷ (1+目的地负载) ÷ 路程 */
      const outs = adj[z.id].filter(({ e }) => this.isOpen(e));
      if (!outs.length || roamAmt <= 0) return;
      const wf = ({ e, to }) => {
        const dz = AF.CFG.zoneById[to];
        const weatherOk = dz.outdoor ? Math.max(0.15, 1 - sev * 0.75) : 1.1;
        let bias = 1;
        const db = this.divertBias && this.divertBias[to];
        if (db && db.t > this.tick) bias = db.w;
        if (this.zoneClosed[to]) bias *= 0.25;              // 已管控分区大幅降低吸引力
        return bias * AF.reachAttr(to) * weatherOk / (1 + (this.occ[to] / dz.cap) * 1.6) / Math.sqrt(e.min);
      };
      const wsum = outs.reduce((s, o) => s + wf(o), 0) || 1;
      outs.forEach(({ e, to }) => {
        const key = e.id + '|' + to;
        dirDemand[key] = (dirDemand[key] || 0) + roamAmt * (wf({ e, to }) / wsum);
      });
      this.occ[z.id] -= roamAmt;
      if (this.occ[z.id] < 0) this.occ[z.id] = 0;   // 数值兜底，防止负人数
    });

    /* 4) 边容量约束：需求 > 容量则按比例放行，溢出退回原分区形成积压 */
    Object.keys(dirDemand).forEach(key => {
      const [eid, to] = key.split('|');
      const e = this.edgeById(eid);
      const dem = dirDemand[key];
      if (!e || dem <= 0.01) return;
      const from = e.a === to ? e.b : e.a;
      if (!this.isOpen(e)) {
        this.occ[from] += dem;
        this.backlog[from] = (this.backlog[from] || 0) + dem;
        return;
      }
      const capNow = e.cap * dt * (e.mode === 'cable' ? (1 - sev * 0.35) : (1 - sev * 0.15));
      const pass = Math.min(dem, capNow);
      if (pass < dem) {
        this.occ[from] += dem - pass;
        this.backlog[from] = (this.backlog[from] || 0) + (dem - pass);
      }
      if (pass > 0.5) {
        this.enqueue(e.id, { amt: pass, target: to, at: this.tick + this.walkTicks(e) });
        this.personMin += pass * e.min;
      }
    });

    /* 5) 硬容量管控：超过 hard 的分区自动封闭入口（安全红线，不可被策略推翻） */
    AF.CFG.zones.forEach(z => {
      if (this.occ[z.id] > z.hard) {
        z.closedAt = minute;
        this.zoneClosed[z.id] = true;
      } else if (this.zoneClosed[z.id] && this.occ[z.id] < z.cap * 0.9) {
        this.zoneClosed[z.id] = false;
      }
    });

    /* 6) 快照 */
    this.snapshot(E);
    return this;
  }

  enqueue(edgeId, pk) {
    if (!this.pipes[edgeId]) this.pipes[edgeId] = [];
    this.pipes[edgeId].push(pk);
  }
  walkTicks(e) { return Math.max(1, Math.round(e.min / AF.CFG.tick)); }

  snapshot(E) {
    const loads = AF.CFG.zones.map(z => this.occ[z.id] / z.cap);
    this.history.push({
      tick: this.tick, minute: this.minute,
      occ: Object.assign({}, this.occ),
      total: AF.CFG.zones.reduce((s, z) => s + this.occ[z.id], 0),
      weather: E.weather, sev: E.sev,
      backlog: Object.assign({}, this.backlog),
      gini: AF.gini(loads)
    });
  }

  /* ---- 克隆：用于前瞻预测与 what-if ---- */
  clone() {
    const c = Object.create(AF.Sim.prototype);
    c.seed = this.seed; c.rand = AF.util.rng(this.seed + this.tick);
    c.tick = this.tick; c.minute = this.minute;
    c.occ = Object.assign({}, this.occ);
    c.backlog = Object.assign({}, this.backlog);
    c.pipes = {}; AF.CFG.edges.forEach(e => c.pipes[e.id] = this.pipes[e.id].map(p => Object.assign({}, p)));
    c.closed = Object.assign({}, this.closed);
    c.zoneClosed = Object.assign({}, this.zoneClosed);
    c.totalIn = this.totalIn; c.totalOut = this.totalOut; c.personMin = this.personMin;
    c.arrivalRing = this.arrivalRing.slice();
    c.history = []; c.predLog = []; c.alertLog = []; c.policyLog = [];
    c.extraClosed = Object.assign({}, this.extraClosed);
    c.surge = this.surge ? Object.assign({}, this.surge) : null;
    c._routeCache = this._routeCache;
    return c;
  }

  /* ---- 前瞻：前推 horizon 个时间片，返回分区分位数带 ---- */
  forecast(horizon = 24, samples = 3) {
    const runs = [];
    for (let s = 0; s < samples; s++) {
      const c = this.clone();
      const series = {};
      AF.CFG.zones.forEach(z => series[z.id] = []);
      const jitter = 1 + (s - (samples - 1) / 2) * 0.14;   // 到达抖动带
      for (let k = 0; k < horizon; k++) {
        c.stepWith(jitter);
        AF.CFG.zones.forEach(z => series[z.id].push(c.occ[z.id]));
        if (c.minute >= AF.CFG.closeMin) break;
      }
      runs.push(series);
    }
    const out = { ticks: [], zones: {}, ci: {} };
    AF.CFG.zones.forEach(z => {
      const rows = runs.map(r => r[z.id]);
      const n = Math.max(...rows.map(r => r.length));
      const mid = [], lo = [], hi = [];
      for (let i = 0; i < n; i++) {
        const vals = rows.map(r => r[i] ?? r[r.length - 1] ?? 0).sort((a, b) => a - b);
        mid.push(vals[Math.floor(vals.length / 2)]);
        lo.push(vals[0]); hi.push(vals[vals.length - 1]);
      }
      out.zones[z.id] = mid; out.ci[z.id] = { lo, hi };
    });
    /* ticks 长度必须与序列一致（闭园截断后序列会变短） */
    const realLen = out.zones[AF.CFG.zones[0].id].length;
    for (let k = 0; k < realLen; k++) out.ticks.push(this.minute + (k + 1) * AF.CFG.tick);
    return out;
  }
  /* 带到达倍率的推进（预测专用，不改动真实状态外的指标） */
  stepWith(mult = 1) {
    const savedIn = this.totalIn;
    this.mults = mult;
    this.step();
    this.totalIn = savedIn;
    return this;
  }
};

/* ---- 基尼系数：衡量各分区负载是否均衡 ---- */
AF.gini = function (arr) {
  const a = arr.filter(v => isFinite(v)).sort((x, y) => x - y);
  if (!a.length) return 0;
  const n = a.length, sum = a.reduce((s, v) => s + v, 0);
  if (sum <= 0) return 0;
  let acc = 0;
  for (let i = 0; i < n; i++) acc += (i + 1) * a[i];
  return (2 * acc) / (n * sum) - (n + 1) / n;
};

/* ============================================================
 * 风险识别
 * ============================================================ */
AF.Risk = {
  level(ratio) {
    if (ratio < 0.70) return AF.CFG.riskLevels[0];
    if (ratio < 0.90) return AF.CFG.riskLevels[1];
    if (ratio < 1.05) return AF.CFG.riskLevels[2];
    return AF.CFG.riskLevels[3];
  },

  /* 综合风险指数：负载为主，增速/出口能力/天气/瓶颈修正 */
  index(z, sim, fc) {
    const curr = sim.occ[z.id];
    const peak = Math.max(...(fc.zones[z.id] || [curr]));
    const ratio = peak / z.cap;
    const growth = peak > curr ? (peak - curr) / Math.max(200, curr) : 0;
    const outCap = AF.CFG.edges.filter(e => e.a === z.id || e.b === z.id)
      .reduce((s, e) => s + e.cap, 0);
    const exitRatio = AF.util.clamp(outCap / Math.max(1, z.cap / z.dwell) / 8, 0, 1);
    const sev = sim.history.length ? sim.history[sim.history.length - 1].sev : 0;
    const bottleneck = z.kind === 'artery' || z.kind === 'trail' ? 1 : (z.cap < 1300 ? 0.8 : 0.4);
    const idx = AF.util.clamp(
      0.62 * Math.min(1.35, ratio) + 0.14 * Math.min(1, growth) +
      0.10 * (1 - exitRatio) + 0.10 * sev + 0.04 * bottleneck, 0, 1.35);
    /* 触碰硬容量的剩余时间 */
    let tte = null;
    const series = fc.zones[z.id] || [];
    for (let i = 0; i < series.length; i++) {
      if (series[i] >= z.cap) { tte = (i + 1) * AF.CFG.tick; break; }
    }
    return {
      id: z.id, name: z.name, curr, peak, ratio, growth, exitRatio, sev, bottleneck,
      index: idx, level: this.level(ratio), tte,
      loadRatio: curr / z.cap,
      hardIn: Math.max(0, z.hard - peak)
    };
  },

  /* 全园扫描 */
  scan(sim, fc) {
    const rows = AF.CFG.zones.map(z => this.index(z, sim, fc));
    rows.sort((a, b) => b.index - a.index);
    const parkLoad = rows.reduce((s, r) => s + r.curr, 0) /
      AF.CFG.zones.reduce((s, z) => s + z.cap, 0);
    return {
      rows, parkLoad,
      parkLevel: this.level(parkLoad),
      alerts: rows.filter(r => r.level.key === 'red' || r.level.key === 'orange'),
      worst: rows[0]
    };
  }
};

/* ============================================================
 * 餐饮排队：需求 = 时段系数 × 分区滞留；天气把户外需求挤向室内
 * ============================================================ */
AF.Dining = {
  demandRatio(minute) {
    const m = minute;
    if (m >= 11 * 60 + 30 && m <= 13 * 60 + 30) return 0.34;
    if (m >= 11 * 60 && m < 11 * 60 + 30) return 0.18;
    if (m > 13 * 60 + 30 && m <= 15 * 60) return 0.14;
    return 0.09;
  },
  snapshot(sim) {
    const ratio = this.demandRatio(sim.minute);
    const sev = sim.history.length ? sim.history[sim.history.length - 1].sev : 0;
    const indoorShift = sev * 0.55;
    const list = AF.CFG.dining.map(d => {
      const occ = sim.occ[d.zone] || 0;
      const share = Math.max(0.2, d.indoor ? 1 + indoorShift : 1 - indoorShift);
      /* 到达率（人/min）= 该区滞留 × 时段就餐占比 × 室内外转移 ÷ 60 */
      const arrivalRate = occ * ratio * share / 60;
      const rEff = d.r * (d.indoor ? 1 : (1 - sev * 0.3));
      /* 稳态积压：到达率超过服务能力的部分在 ~22 分钟内堆积 */
      const backlog = Math.max(0, arrivalRate - rEff) * 22;
      const wait = Math.min(75, Math.round(backlog / Math.max(0.5, rEff)));
      return {
        id: d.id, name: d.name, zone: d.zone, zoneName: AF.CFG.zoneById[d.zone].name,
        indoor: d.indoor, style: d.style, price: d.price,
        queue: Math.round(backlog), wait,
        seats: d.seats, util: Math.min(1, occ * ratio / d.seats),
        arrivalRate
      };
    });
    list.sort((a, b) => b.wait - a.wait);
    return list;
  }
};
