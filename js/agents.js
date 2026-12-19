/* ============================================================
 * agents.js — 多智能体协同决策
 *
 * 架构：黑板（Blackboard）+ 提案-评估-仲裁
 *   1) 每个 Agent 只读黑板（实时态势 + 预测 + 风险 + 餐饮），独立提案
 *   2) 仲裁器统一评估：体验收益 / 运营成本 / 风险变化 / 安全硬约束
 *   3) 安全 Agent 持一票否决权（不可被收益覆盖）
 *   4) 通过的提案写回仿真状态（真正改变客流），下一 tick 生效
 * ============================================================ */
window.AF = window.AF || {};

AF.Agents = class {
  constructor() {
    this.log = [];                  // 决策流水（供 UI 渲染）
    this.active = [];               // 生效中的策略
    this.pendingVeto = [];
    this.lastCycleTick = -99;
    this.stats = { proposals: 0, adopted: 0, vetoed: 0, latency: [] };
  }

  reset() {
    this.log = []; this.active = []; this.lastCycleTick = -99;
    this.stats = { proposals: 0, adopted: 0, vetoed: 0, latency: [] };
  }

  /* ---------- 上下文快照 ---------- */
  context(sim, fc, risk, dining) {
    const h = sim.history[sim.history.length - 1] || { sev: 0, weather: {} };
    return {
      sim, fc, risk, dining,
      minute: sim.minute, tick: sim.tick,
      sev: h.sev, weather: h.weather,
      parkLoad: risk.parkLoad,
      rows: risk.rows, worst: risk.worst
    };
  }

  /* ---------- 各智能体的提案逻辑 ---------- */
  flowProposals(ctx) {
    const out = [];
    ctx.rows.filter(r => r.level.key === 'orange' || r.level.key === 'red' || (r.tte !== null && r.tte <= 60))
      .slice(0, 3).forEach(r => {
        const z = AF.CFG.zoneById[r.id];
        /* 找负载最低、且当前可达的承接方（排除已管控、古道与出入口） */
        const nb = AF.CFG.edges
          .filter(e => (e.a === r.id || e.b === r.id) && !ctx.sim.closed[e.id] && !ctx.sim.extraClosed[e.id])
          .map(e => (e.a === r.id ? e.b : e.a))
          .filter(id => !ctx.sim.zoneClosed[id] && ['trail', 'gate'].indexOf(AF.CFG.zoneById[id].kind) < 0)
          .map(id => ({ id, load: ctx.sim.occ[id] / AF.CFG.zoneById[id].cap }))
          .sort((x, y) => x.load - y.load)[0];
        if (nb && nb.load < 0.62) {
          const dz = AF.CFG.zoneById[nb.id];
          const gain = Math.round(AF.util.clamp((r.ratio - nb.load) * 55, 10, 95));
          out.push({
            agent: 'flow', kind: 'divert', target: r.id, to: nb.id,
            title: `分流：${z.name} → ${dz.name}`,
            detail: `${z.name} 负载 ${AF.util.pct(r.loadRatio)}，${r.tte ? `${r.tte} 分钟后触顶` : '已超舒适容量'}；${dz.name} 仅 ${AF.util.pct(nb.load)}，可承接约 ${AF.util.int(dz.cap * 0.35)} 人。建议入口广播 + 摆渡车改道。`,
            gain, cost: 18, riskDelta: -0.18 * (r.ratio - nb.load),
            effect: { bias: { [nb.id]: 1.0, [r.id]: 1.0 }, ticks: 8 }
          });
        }
        /* 备用通道启用（默认关闭的 trail 边，如东湖马鞍山山径） */
        const te = AF.CFG.trailEdge;
        if (te) {
          const trailClosed = ctx.sim.closed[te.id] || ctx.sim.extraClosed[te.id];
          const otherId = te.a === r.id ? te.b : te.a;
          if (trailClosed && r.id === te.a && r.ratio > 0.75 && ctx.sev < 0.35) {
            const other = AF.CFG.zoneById[otherId];
            out.push({
              agent: 'flow', kind: 'openTrail', target: otherId,
              title: `启用备用通道：${other.name}`,
              detail: `${z.name} 积压 ${AF.util.int(r.curr)} 人，主通道运力受压。启用备用步道（+${te.cap} 人/min）可分担客流，但步行约 ${te.min + 25} 分钟、坡度较大，建议仅向青年客群定向推荐。`,
              gain: 62, cost: 26, riskDelta: -0.22,
              effect: { openEdge: AF.CFG.edges.filter(e => e.defaultClosed).map(e => e.id), ticks: 12 }
            });
          }
        }
        /* 门口限流 */
        if (r.level.key === 'red' && AF.CFG.gateIds.indexOf(r.id) >= 0) {
          out.push({
            agent: 'flow', kind: 'limitGate', target: r.id,
            title: `入口限流：${z.name}`,
            detail: `预计 ${r.tte || 30} 分钟内达硬容量 ${z.hard} 人，建议闸机降速 30% 并启动分时段预约核验。`,
            gain: 48, cost: 40, riskDelta: -0.3,
            effect: { entryFactor: { [r.id]: 0.7 }, ticks: 10 }
          });
        }
      });
    return out;
  }

  routeProposals(ctx) {
    const out = [];
    /* 高热度核心点位，用单向循环替代双向对流 */
    const hotSpots = AF.CFG.zones.filter(z => (z.kind === 'spot' || z.kind === 'artery') && z.pop >= 0.75).map(z => z.id);
    hotSpots.forEach(id => {
      const r = ctx.rows.find(x => x.id === id);
      if (!r || r.ratio < 0.85) return;
      const z = AF.CFG.zoneById[id];
      out.push({
        agent: 'route', kind: 'oneWay', target: id,
        title: `单向游览：${z.name}`,
        detail: `该段进出客流对撞，双向通行效率损失约 30%。建议 ${AF.util.hhmm(ctx.minute)} 起实行「进出行分离」单向组织，并在关键节点设引导员。`,
        gain: 55, cost: 22, riskDelta: -0.14,
        effect: { oneWay: [id], ticks: 10 }
      });
    });
    /* 整体动线优化建议（面向游客端推送） */
    const heavy = ctx.rows.filter(r => r.ratio > 0.9);
    if (heavy.length >= 2) {
      const alt = ctx.rows.filter(r => r.ratio < 0.5).slice(0, 2)
        .map(r => AF.CFG.zoneById[r.id].name).join('、');
      const bias = {};
      heavy.slice(0, 2).forEach(r => { bias[r.id] = 0.8; });
      out.push({
        agent: 'route', kind: 'reroute', target: 'park',
        title: '全园动线重排推送',
        detail: `当前 ${heavy.length} 个分区超阈值，建议向园内游客推送「逆序游览」方案：先 ${alt}，午后回落再去核心点位，预计人均少排队 25-40 分钟。`,
        gain: 70, cost: 12, riskDelta: -0.16,
        effect: { bias, ticks: 8 }
      });
    }
    return out;
  }

  foodProposals(ctx) {
    const out = [];
    const worst = ctx.dining[0];
    if (!worst || worst.wait < 30) return out;
    /* 找排队最轻、且同区或邻区的替代点 */
    const alt = ctx.dining.slice().reverse().find(d => d.wait <= Math.max(12, worst.wait * 0.4));
    if (alt) {
      out.push({
        agent: 'food', kind: 'diningShift', target: worst.zone,
        title: `餐饮错峰：${worst.name} → ${alt.name}`,
        detail: `${worst.name} 排队 ${worst.wait} 分钟（${worst.queue} 人），${alt.name} 仅 ${alt.wait} 分钟。建议向该区域游客推送替代点，并对 ${alt.name} 发放 9 折券引流。`,
        gain: 66, cost: 16, riskDelta: -0.05,
        effect: { diningBias: { [alt.id]: 1.5 }, ticks: 8 }
      });
    }
    /* 移动餐车：把供给送到需求处 */
    const hotZone = ctx.rows.find(r => r.ratio > 1.0);
    if (hotZone) {
      out.push({
        agent: 'food', kind: 'foodTruck', target: hotZone.id,
        title: `移动餐车调度至${AF.CFG.zoneById[hotZone.id].name}`,
        detail: `该区滞留 ${AF.util.int(hotZone.curr)} 人且排队外溢，调度 2 台移动餐车（供餐能力 120 份/时）可将平均等待压降约 12 分钟。`,
        gain: 52, cost: 34, riskDelta: -0.03,
        effect: { truck: [hotZone.id], ticks: 10 }
      });
    }
    return out;
  }

  safetyProposals(ctx) {
    const out = [];
    if (ctx.sev > 0.5) {
      const outdoorHot = ctx.rows.filter(r => AF.CFG.zoneById[r.id].outdoor && r.ratio > 0.7);
      /* 高敏感户外点位：热度高且户外，降雨时建议临时关闭 */
      const sensitive = ctx.rows.filter(r => {
        const z = AF.CFG.zoneById[r.id];
        return z.outdoor && z.kind !== 'gate' && z.pop >= 0.8;
      }).map(r => AF.CFG.zoneById[r.id].name).slice(0, 2);
      out.push({
        agent: 'safety', kind: 'weatherAlert', target: 'park',
        title: `强降雨预警（${ctx.weather.rain.toFixed(1)} mm/h）`,
        detail: `雨强已达 ${ctx.weather.rain.toFixed(1)} mm/h，能见度 ${Math.round(ctx.weather.vis)} km。${outdoorHot.map(r => AF.CFG.zoneById[r.id].name).join('、') || '户外区域'} 需启动避雨引导${sensitive.length ? `，${sensitive.join('、')} 建议临时关闭` : ''}，广播间隔缩短至 5 分钟。`,
        gain: 88, cost: 30, riskDelta: -0.4, priority: 100,
        effect: { closeOutdoor: true, ticks: 6 }
      });
    }
    const overHard = ctx.rows.filter(r => r.curr > AF.CFG.zoneById[r.id].hard * 0.95);
    overHard.forEach(r => {
      out.push({
        agent: 'safety', kind: 'hardStop', target: r.id,
        title: `安全红线：${r.name} 强制管控`,
        detail: `当前 ${AF.util.int(r.curr)} 人 / 硬容量 ${AF.CFG.zoneById[r.id].hard} 人，启动只出不进并开放应急疏散通道。`,
        gain: 96, cost: 55, riskDelta: -0.55, priority: 110, hard: true,
        effect: { zoneClosed: [r.id], ticks: 4 }
      });
    });
    return out;
  }

  /* ---------- 仲裁 ---------- */
  arbitrate(proposals, ctx) {
    const decisions = [];
    proposals.forEach(p => {
      if (p.hard) { decisions.push({ ...p, verdict: 'adopt', reason: '安全红线，直接执行（不需仲裁）' }); return; }

      /* 安全一票否决：能否决"把客流推向已高危分区"的提案 */
      let veto = null;
      if (p.effect && p.effect.bias) {
        Object.keys(p.effect.bias).forEach(zoneId => {
          const r = ctx.rows.find(x => x.id === zoneId);
          if (r && r.ratio > 0.95 && p.gain < 70) veto = `${r.name} 已达 ${AF.util.pct(r.ratio)}，不得再导入客流（安全否决）`;
        });
      }
      if (p.kind === 'openTrail' && ctx.sev > 0.5) veto = '强降雨下山地步道湿滑，禁止开放古道（安全否决）';
      if (veto) {
        this.stats.vetoed++;
        decisions.push({ ...p, verdict: 'veto', reason: veto });
        return;
      }

      /* 效用函数：体验收益 − 运营成本 + 风险下降，并扣除"目标本身已排队"的隐性成本 */
      let costAdj = p.cost;
      if (p.target) {
        const dish = ctx.dining.find(d => d.zone === p.target);
        if (dish && dish.wait > 25) costAdj += (dish.wait - 25) * 0.8;   // 把人送到排队区，成本更高
      }
      const score = 0.45 * (p.gain / 100) - 0.25 * (costAdj / 100) + 0.40 * Math.max(0, -p.riskDelta);
      decisions.push({ ...p, score: Math.round(score * 100) / 100, verdict: score > 0.18 ? 'adopt' : 'reject',
        reason: score > 0.18 ? '综合效用达标，采纳' : `综合效用 ${score.toFixed(2)} 偏低（收益不足以覆盖运营成本）` });
    });
    /* 按类别去重，每类最多采纳 1 条，全园最多 3 条 */
    const adopted = [];
    const byKind = {};
    decisions.filter(d => d.verdict === 'adopt').sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.score - a.score)
      .forEach(d => {
        if (adopted.length >= 3) return;
        const key = d.kind === 'divert' ? 'divert' + d.target : d.kind;
        if (byKind[key]) return;
        byKind[key] = 1; adopted.push(d);
      });
    return { decisions, adopted };
  }

  /* ---------- 策略落地：真正改变仿真状态 ---------- */
  apply(adopted, sim) {
    adopted.forEach(d => {
      const ttl = (d.effect && d.effect.ticks) || 6;
      /* 同类同目标只保留最新一条，避免策略面板堆叠重复项 */
      this.active = this.active.filter(a => !(a.kind === d.kind && (a.target || '') === (d.target || '')));
      if (d.effect) {
        if (d.effect.bias) {
          sim.divertBias = sim.divertBias || {};
          Object.keys(d.effect.bias).forEach(k => { sim.divertBias[k] = { t: sim.tick + ttl, w: d.effect.bias[k] }; });
        }
        if (d.effect.openEdge) d.effect.openEdge.forEach(eid => { sim.extraClosed[eid] = false; sim.closed[eid] = false; });
        if (d.effect.entryFactor) {
          sim.entryFactor = sim.entryFactor || {};
          Object.keys(d.effect.entryFactor).forEach(k => { sim.entryFactor[k] = { t: sim.tick + ttl, f: d.effect.entryFactor[k] }; });
        }
        if (d.effect.zoneClosed) d.effect.zoneClosed.forEach(zid => { sim.zoneClosed[zid] = true; });
        if (d.effect.closeOutdoor) {
          AF.CFG.zones.filter(z => z.outdoor && z.kind !== 'gate' && z.kind !== 'trail')
            .forEach(z => { sim.zoneClosed[z.id] = true; });
        }
        if (d.effect.oneWay) { sim.oneWay = sim.oneWay || {}; d.effect.oneWay.forEach(z => sim.oneWay[z] = sim.tick + ttl); }
        if (d.effect.diningBias) { sim.diningBias = Object.assign(sim.diningBias || {}, d.effect.diningBias); }
        if (d.effect.truck) { sim.trucks = (sim.trucks || []).concat(d.effect.truck.map(z => ({ zone: z, until: sim.tick + ttl }))); }
      }
      this.active.push({ ...d, until: sim.tick + ttl, started: sim.tick });
    });
    /* 过期清理 */
    this.active = this.active.filter(a => a.until > sim.tick);
  }

  /* ---------- 一轮完整协同 ---------- */
  cycle(sim, fc, risk, dining) {
    const ctx = this.context(sim, fc, risk, dining);
    const proposals = [
      ...this.safetyProposals(ctx),
      ...this.flowProposals(ctx),
      ...this.routeProposals(ctx),
      ...this.foodProposals(ctx)
    ];
    this.stats.proposals += proposals.length;
    const { decisions, adopted } = this.arbitrate(proposals, ctx);
    this.stats.adopted += adopted.length;
    this.apply(adopted, sim);
    this.lastCycleTick = sim.tick;

    if (proposals.length) {
      const summary = adopted.length
        ? `采纳 ${adopted.length} 项 · ${adopted[0].title}`
        : (decisions.some(d => d.verdict === 'veto') ? '提案被安全约束否决' : '无提案达到采纳阈值');
      const prev = this.log[0];
      if (prev && prev.summary === summary) {          // 同一结论不重复刷屏，只累加次数
        prev.minute = sim.minute; prev.repeat = (prev.repeat || 1) + 1;
        return prev;
      }
      this.log.unshift({
        tick: sim.tick, minute: sim.minute,
        proposals, decisions, adopted, summary
      });
      if (this.log.length > 24) this.log.pop();
    }
    return this.log[0];
  }
};
