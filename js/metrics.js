/* ============================================================
 * metrics.js — 效果评价（在线可计算，不依赖离线标注）
 *
 * 预测类：MAPE、区间覆盖率 PICP、峰值时刻命中
 * 决策类：拥堵时长、平均排队、负载基尼、人均在途、响应时延
 * ============================================================ */
window.AF = window.AF || {};

AF.Metrics = class {
  constructor() { this.reset(); }

  reset() {
    this.pending = {};          // tick -> 预测
    this.pairs = [];            // {zid, actual, pred}
    this.picp = { hit: 0, tot: 0 };
    this.congTicks = 0;         // 全园 tick 中"存在红区"的数量
    this.zoneCong = {};         // 分区拥堵 tick 数
    this.peak = { predTick: null, predVal: 0, actualTick: null, actualVal: 0 };
    this.adoptions = [];        // 策略生效记录，用于响应时延
    this.waits = [];
  }

  /* 存下本次预测，供未来 tick 对账 */
  store(sim, fc) {
    const t0 = sim.tick;
    fc.ticks.forEach((m, i) => {
      const tk = Math.round((m - AF.CFG.openMin) / AF.CFG.tick);
      const zones = {}, lo = {}, hi = {};
      AF.CFG.zones.forEach(z => {
        zones[z.id] = fc.zones[z.id][i] ?? 0;
        lo[z.id] = fc.ci[z.id].lo[i] ?? 0;
        hi[z.id] = fc.ci[z.id].hi[i] ?? 0;
      });
      this.pending[tk] = { zones, lo, hi, madeAt: t0 };
      /* 峰值时刻预测（仅记录"1 小时前"的那次，避免同一时刻多版本） */
      const total = Object.values(zones).reduce((s, v) => s + v, 0);
      const horizonTicks = tk - t0;
      if (horizonTicks === 4 && total > this.peak.predVal) { this.peak.predTick = tk; this.peak.predVal = total; }
    });
  }

  /* 每个 tick 事后对账 */
  observe(sim) {
    const p = this.pending[sim.tick];
    const total = AF.CFG.zones.reduce((s, z) => s + sim.occ[z.id], 0);

    if (!this.peak.actualVal || total > this.peak.actualVal) {
      this.peak.actualVal = total; this.peak.actualTick = sim.tick;
    }

    if (p) {
      AF.CFG.zones.forEach(z => {
        const a = sim.occ[z.id], f = p.zones[z.id];
        if (a > 80) this.pairs.push({ zid: z.id, actual: a, pred: f });
        this.picp.tot++;
        if (a >= p.lo[z.id] && a <= p.hi[z.id]) this.picp.hit++;
      });
      delete this.pending[sim.tick];
    }

    /* 拥堵：任一分区超过舒适容量即计一次 */
    let red = false;
    AF.CFG.zones.forEach(z => {
      const ratio = sim.occ[z.id] / z.cap;
      if (ratio > 1.0) { red = true; this.zoneCong[z.id] = (this.zoneCong[z.id] || 0) + 1; }
    });
    if (red) this.congTicks++;

    /* 响应时延：策略生效后，目标负载首次明显回落所需时间 */
    this.adoptions.forEach(a => {
      if (a.done) return;
      let now;
      if (!a.target || a.target === 'park' || !AF.CFG.zoneById[a.target]) {
        const cap = AF.CFG.zones.reduce((s, z) => s + z.cap, 0);
        now = AF.CFG.zones.reduce((s, z) => s + sim.occ[z.id], 0) / cap;
      } else {
        now = sim.occ[a.target] / AF.CFG.zoneById[a.target].cap;
      }
      /* 连续 2 个时间片不再上涨，即视为策略已"止涨"（现场真正能感知的转折点） */
      if (a.prev !== undefined && now <= a.prev + 0.002) a.calm = (a.calm || 0) + 1;
      else a.calm = 0;
      a.prev = now;
      if (a.calm >= 2) { a.done = 1; a.latency = (sim.tick - a.tick - 1) * AF.CFG.tick; }
      else if (sim.tick - a.tick > 10) { a.done = 1; a.latency = null; }
    });
  }

  registerAdoption(sim, adopted) {
    const cap = AF.CFG.zones.reduce((s, z) => s + z.cap, 0);
    adopted.forEach(a => {
      const z = AF.CFG.zoneById[a.target];
      this.adoptions.push({
        tick: sim.tick, target: a.target || 'park', kind: a.kind,
        base: z ? sim.occ[a.target] / z.cap
                : AF.CFG.zones.reduce((s, x) => s + sim.occ[x.id], 0) / cap
      });
    });
  }

  /* 汇总 */
  summary(sim) {
    const mape = this.pairs.length
      ? this.pairs.reduce((s, p) => s + Math.abs(p.pred - p.actual) / Math.max(60, p.actual), 0) / this.pairs.length : 0;
    const picp = this.picp.tot ? this.picp.hit / this.picp.tot : 0;
    const lats = this.adoptions.filter(a => a.latency !== null && a.latency !== undefined).map(a => a.latency);
    const avgLat = lats.length ? lats.reduce((s, v) => s + v, 0) / lats.length : null;
    const peakErr = (this.peak.predTick !== null && this.peak.actualTick !== null)
      ? (this.peak.actualTick - this.peak.predTick) * AF.CFG.tick : null;

    /* 负载基尼：越低越均衡 */
    const loads = AF.CFG.zones.map(z => sim.occ[z.id] / z.cap);
    const gini = AF.gini(loads);

    return {
      mape, picp, peakErr,
      actualPeak: this.peak.actualVal, actualPeakTick: this.peak.actualTick,
      predPeak: this.peak.predVal, predPeakTick: this.peak.predTick,
      congTicks: this.congTicks, zoneCong: this.zoneCong,
      gini,
      perCapitaTransit: sim.totalIn > 0 ? sim.personMin / sim.totalIn : 0,
      throughput: sim.totalOut,
      avgLatency: avgLat,
      samples: this.pairs.length
    };
  }
};
