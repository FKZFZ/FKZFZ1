/* ============================================================
 * mapview.js — 景区平面态势图（SVG，一次构建、增量更新）
 * 只用坐标不用底图：景区内部导览不需要地理底图，也规避了地图合规问题。
 * ============================================================ */
window.AF = window.AF || {};

AF.MapView = class {
  constructor(host, onSelect) {
    this.host = host;
    this.onSelect = onSelect;
    this.selected = AF.CFG.defaultZone;
    this.showHeat = true;
    this.build();
  }

  build() {
    const W = AF.CFG.canvas.w, H = AF.CFG.canvas.h;
    this.host.innerHTML = '';
    const s = AF.Chart.el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid meet' });
    s.style.display = 'block';
    this.svg = s;

    const defs = AF.Chart.el('defs');
    ['#1D9E75', '#C99A00', '#D85A30', '#A32D2D'].forEach((c, i) => {
      const g = AF.Chart.el('radialGradient', { id: 'heat' + i });
      g.appendChild(AF.Chart.el('stop', { offset: '0%', 'stop-color': c, 'stop-opacity': 0.55 }));
      g.appendChild(AF.Chart.el('stop', { offset: '70%', 'stop-color': c, 'stop-opacity': 0.16 }));
      g.appendChild(AF.Chart.el('stop', { offset: '100%', 'stop-color': c, 'stop-opacity': 0 }));
      defs.appendChild(g);
    });
    const glow = AF.Chart.el('filter', { id: 'glow', x: '-60%', y: '-60%', width: '220%', height: '220%' });
    glow.appendChild(AF.Chart.el('feGaussianBlur', { stdDeviation: '4', result: 'b' }));
    defs.appendChild(glow);
    s.appendChild(defs);

    /* 地形装饰：山体等高线感 */
    const terrain = AF.Chart.el('g', { opacity: '0.5' });
    [
      'M60,300 C140,240 200,250 250,200 C300,150 360,120 430,140 C500,160 540,120 600,150',
      'M40,360 C120,320 190,330 260,290 C330,250 400,250 470,220 C540,190 600,200 660,170',
      'M90,420 C170,390 240,400 320,370 C400,340 470,350 540,320 C600,295 650,300 690,280'
    ].forEach(d => terrain.appendChild(AF.Chart.el('path', { d, fill: 'none', stroke: '#E0CDA6', 'stroke-width': 1, 'stroke-dasharray': '1 4' })));
    s.appendChild(terrain);

    /* 网格 */
    const grid = AF.Chart.el('g', { opacity: '0.55' });
    for (let x = 40; x < W; x += 40) grid.appendChild(AF.Chart.el('line', { x1: x, x2: x, y1: 0, y2: H, stroke: '#F0E4C9', 'stroke-width': 1 }));
    for (let y = 20; y < H; y += 40) grid.appendChild(AF.Chart.el('line', { x1: 0, x2: W, y1: y, y2: y, stroke: '#F0E4C9', 'stroke-width': 1 }));
    s.appendChild(grid);

    /* 边（walk / cable / bike / trail） */
    this.edgeG = AF.Chart.el('g');
    this.edges = {};
    AF.CFG.edges.forEach(e => {
      const a = AF.CFG.zoneById[e.a], b = AF.CFG.zoneById[e.b];
      const special = e.mode === 'cable' || e.mode === 'bike';
      const line = AF.Chart.el('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: special ? '#B98A4E' : '#E3D2B4',
        'stroke-width': special ? 5 : Math.max(2, e.cap / 30),
        'stroke-linecap': 'round'
      });
      line.style.transition = 'stroke .3s';
      if (special) line.setAttribute('stroke-dasharray', '7 3');
      this.edgeG.appendChild(line);
      const label = AF.Chart.el('text', {
        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 4, 'text-anchor': 'middle',
        'font-size': 8.5, fill: '#8B7558', 'fill-opacity': 0, 'pointer-events': 'none'
      }, `${e.min}′`);
      label.dataset.eid = e.id;
      this.edgeG.appendChild(label);
      this.edges[e.id] = { line, label, e };
    });
    s.appendChild(this.edgeG);

    /* 路线高亮层 */
    this.routeG = AF.Chart.el('g');
    s.appendChild(this.routeG);

    /* 热力 + 分区 */
    this.heatG = AF.Chart.el('g');
    this.zoneG = AF.Chart.el('g');
    this.nodes = {};
    AF.CFG.zones.forEach(z => {
      const r = 8 + Math.sqrt(z.cap) / 5;
      const heat = AF.Chart.el('circle', { cx: z.x, cy: z.y, r: r * 2.05, fill: 'url(#heat0)', opacity: 0 });
      this.heatG.appendChild(heat);

      const g = AF.Chart.el('g', { style: 'cursor:pointer' });
      const ring = AF.Chart.el('circle', {
        cx: z.x, cy: z.y, r, fill: '#FFFDF8', stroke: '#C9B48E', 'stroke-width': 1.5
      });
      ring.style.transition = 'all .4s';
      const core = AF.Chart.el('circle', { cx: z.x, cy: z.y, r: r - 3, fill: '#1D9E75', opacity: 0.35 });
      const pulse = AF.Chart.el('circle', { cx: z.x, cy: z.y, r, fill: 'none', stroke: '#A32D2D', 'stroke-width': 1.5, opacity: 0 });
      pulse.style.animation = 'pulse 1.6s ease-out infinite';
      const label = AF.Chart.el('text', {
        x: z.x, y: z.y + r + 12, 'text-anchor': 'middle', 'font-size': 10.5, fill: '#6E5B41', 'font-weight': 500
      }, z.name);
      const val = AF.Chart.el('text', {
        x: z.x, y: z.y + 3.5, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#332515', 'pointer-events': 'none'
      }, '');
      g.appendChild(ring); g.appendChild(core); g.appendChild(pulse);
      g.appendChild(val); g.appendChild(label);
      g.addEventListener('click', () => { this.selected = z.id; this.onSelect && this.onSelect(z.id); });
      this.zoneG.appendChild(g);
      this.nodes[z.id] = { g, ring, core, pulse, label, val, heat, r };
    });
    s.appendChild(this.heatG);
    s.appendChild(this.zoneG);

    /* 图例 */
    const lg = AF.Chart.el('g', { transform: 'translate(14,14)' });
    AF.CFG.riskLevels.forEach((lv, i) => {
      lg.appendChild(AF.Chart.el('rect', { x: 0, y: i * 15, width: 9, height: 9, rx: 2.5, fill: lv.color }));
      lg.appendChild(AF.Chart.el('text', { x: 13, y: i * 15 + 8, 'font-size': 10, fill: '#8B7558' }, lv.name));
    });
    s.appendChild(lg);
    this.host.appendChild(s);
  }

  /* 每 tick 更新 */
  update(sim, risk, route) {
    const levelIdx = { green: 0, yellow: 1, orange: 2, red: 3 };
    risk.rows.forEach(r => {
      const n = this.nodes[r.id];
      if (!n) return;
      const z = AF.CFG.zoneById[r.id];
      const li = levelIdx[r.level.key];
      n.core.setAttribute('fill', r.level.color);
      n.core.setAttribute('opacity', 0.3 + Math.min(0.55, r.loadRatio * 0.45));
      n.ring.setAttribute('stroke', this.selected === r.id ? '#A85626' : r.level.color);
      n.ring.setAttribute('stroke-width', this.selected === r.id ? 3 : 1.5);
      n.heat.setAttribute('fill', `url(#heat${li})`);
      n.heat.setAttribute('opacity', this.showHeat ? 1 : 0);
      n.pulse.setAttribute('opacity', r.level.key === 'red' ? 0.9 : 0);
      n.val.textContent = AF.Chart.compact(r.curr);
      n.val.setAttribute('fill', r.level.key === 'red' ? '#B5432F' : '#332515');
      n.label.setAttribute('fill', this.selected === r.id ? '#A85626' : '#6E5B41');
      n.label.textContent = z.name;
    });

    AF.CFG.edges.forEach(e => {
      const n = this.edges[e.id];
      if (!n) return;
      const special = e.mode === 'cable' || e.mode === 'bike';
      const closed = sim.closed[e.id] || sim.extraClosed[e.id];
      n.line.setAttribute('stroke', closed ? '#C4BCAE' : (special ? '#B98A4E' : '#E3D2B4'));
      n.line.setAttribute('stroke-dasharray', closed ? '2 4' : (special ? '7 3' : 'none'));
      n.line.setAttribute('opacity', closed ? 0.55 : 1);
    });

    /* 路线高亮 */
    this.routeG.innerHTML = '';
    if (route && route.length > 1) {
      for (let i = 0; i < route.length - 1; i++) {
        const a = AF.CFG.zoneById[route[i]], b = AF.CFG.zoneById[route[i + 1]];
        if (!a || !b) continue;
        this.routeG.appendChild(AF.Chart.el('line', {
          x1: a.x, y1: a.y, x2: b.x, y2: b.y,
          stroke: '#C96F3B', 'stroke-width': 3.5, 'stroke-opacity': 0.85, 'stroke-linecap': 'round'
        }));
      }
      route.forEach((id, i) => {
        const z = AF.CFG.zoneById[id];
        if (!z) return;
        this.routeG.appendChild(AF.Chart.el('circle', { cx: z.x, cy: z.y, r: 4, fill: '#C96F3B' }));
        this.routeG.appendChild(AF.Chart.el('text', { x: z.x + 9, y: z.y - 8, 'font-size': 10, fill: '#A85626', 'font-weight': 600 }, String(i + 1)));
      });
    }
  }
};
