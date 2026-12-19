/* ============================================================
 * charts.js — 零依赖 SVG 图表（折线 / 面积 / 横向条 / 环形 / 迷你柱）
 * 只用 SVG，不引 CDN，断网可用。
 * ============================================================ */
window.AF = window.AF || {};

AF.Chart = {
  ns: 'http://www.w3.org/2000/svg',

  el(tag, attrs = {}, text) {
    const n = document.createElementNS(this.ns, tag);
    Object.keys(attrs).forEach(k => n.setAttribute(k, attrs[k]));
    if (text !== undefined) n.textContent = text;
    return n;
  },

  svg(host, w, h) {
    host.innerHTML = '';
    const s = this.el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', height: h, preserveAspectRatio: 'none' });
    s.style.display = 'block';
    host.appendChild(s);
    return s;
  },

  /* ---------- 折线 / 面积 / 预测带 ---------- */
  line(host, cfg) {
    const W = cfg.w || 340, H = cfg.h || 150;
    const pad = { l: cfg.padL ?? 38, r: 10, t: 12, b: 22 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const labels = cfg.labels || [];
    const n = Math.max(1, Math.max(...cfg.series.map(s => s.data.length), labels.length));
    const all = cfg.series.flatMap(s => s.data).filter(v => isFinite(v));
    let yMax = cfg.yMax || Math.max(1, ...all) * 1.15;
    if (cfg.band) yMax = Math.max(yMax, ...cfg.band.hi.filter(isFinite)) * 1.05;
    const yMin = cfg.yMin || 0;

    const X = i => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * iw);
    const Y = v => pad.t + ih - ((v - yMin) / (yMax - yMin)) * ih;

    const s = this.svg(host, W, H);

    /* 网格与 Y 轴 */
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = yMin + (yMax - yMin) * i / ticks;
      s.appendChild(this.el('line', { x1: pad.l, x2: W - pad.r, y1: Y(v), y2: Y(v), stroke: 'currentColor', 'stroke-opacity': i === 0 ? 0.28 : 0.1, 'stroke-width': 1 }));
      s.appendChild(this.el('text', { x: pad.l - 6, y: Y(v) + 3.5, 'text-anchor': 'end', 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.55 }, cfg.yFmt ? cfg.yFmt(v) : this.compact(v)));
    }

    /* X 轴 */
    (cfg.xTicks || labels).forEach((lb, i, arr) => {
      if (lb === undefined || lb === '') return;
      const idx = Math.round(i * (n - 1) / Math.max(1, arr.length - 1));
      s.appendChild(this.el('text', { x: X(idx), y: H - 6, 'text-anchor': 'middle', 'font-size': 9, fill: 'currentColor', 'fill-opacity': 0.5 }, lb));
    });

    /* 预测带（只画有限值区间，避免 NaN 破坏路径） */
    if (cfg.band) {
      const lo = cfg.band.lo, hi = cfg.band.hi;
      let s0 = -1, s1 = -1;
      hi.forEach((v, i) => { if (isFinite(v)) { if (s0 < 0) s0 = i; s1 = i; } });
      if (s0 >= 0) {
        let d = 'M' + X(s0) + ',' + Y(hi[s0]);
        for (let i = s0; i <= s1; i++) d += 'L' + X(i) + ',' + Y(hi[i]);
        for (let i = s1; i >= s0; i--) d += 'L' + X(i) + ',' + Y(lo[i]);
        d += 'Z';
        s.appendChild(this.el('path', { d, fill: cfg.band.color || '#378ADD', 'fill-opacity': 0.14, stroke: 'none' }));
      }
    }

    /* 参考线（容量阈值） */
    (cfg.refs || []).forEach(r => {
      if (r.y > yMax) return;
      s.appendChild(this.el('line', { x1: pad.l, x2: W - pad.r, y1: Y(r.y), y2: Y(r.y), stroke: r.color || '#A32D2D', 'stroke-width': 1, 'stroke-dasharray': '3 3', 'stroke-opacity': 0.75 }));
      s.appendChild(this.el('text', { x: W - pad.r, y: Y(r.y) - 3, 'text-anchor': 'end', 'font-size': 8.5, fill: r.color || '#A32D2D', 'fill-opacity': 0.9 }, r.label));
    });

    /* 数据线（NaN 处断开，不跨越缺口连线） */
    cfg.series.forEach(se => {
      if (!se.data.length) return;
      let d = '', pen = false;
      se.data.forEach((v, i) => {
        if (!isFinite(v)) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(i) + ',' + Y(v);
        pen = true;
      });
      s.appendChild(this.el('path', {
        d, fill: 'none', stroke: se.color, 'stroke-width': se.width || 1.8,
        'stroke-dasharray': se.dash || 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        'stroke-opacity': se.opacity ?? 1
      }));
      if (se.dot) se.data.forEach((v, i) => {
        if (!isFinite(v)) return;
        const c = this.el('circle', { cx: X(i), cy: Y(v), r: 2.2, fill: se.color });
        c.appendChild(this.el('title', {}, `${labels[i] || ''} ${Math.round(v)}`));
        s.appendChild(c);
      });
    });
    return s;
  },

  compact(v) {
    if (v >= 10000) return (v / 10000).toFixed(1) + 'w';
    if (v >= 1000) return Math.round(v / 100) / 10 + 'k';
    return Math.round(v);
  },

  /* ---------- 横向条形（Top N 排行） ---------- */
  barsH(host, items, opts = {}) {
    const W = opts.w || 300, rowH = opts.rowH || 26, H = items.length * rowH + 6;
    const s = this.svg(host, W, H);
    const labelW = opts.labelW || 78;
    const max = opts.max || Math.max(1, ...items.map(i => i.value));
    items.forEach((it, i) => {
      const y = i * rowH + 3;
      s.appendChild(this.el('text', { x: 0, y: y + 10, 'font-size': 10.5, fill: 'currentColor', 'fill-opacity': 0.82 }, it.label));
      const bw = (W - labelW - 46) * Math.min(1, it.value / max);
      s.appendChild(this.el('rect', { x: labelW, y: y + 2, width: Math.max(2, bw), height: 9, rx: 3, fill: it.color || '#378ADD', 'fill-opacity': 0.85 }));
      s.appendChild(this.el('text', { x: W - 2, y: y + 10, 'text-anchor': 'end', 'font-size': 10, fill: 'currentColor', 'fill-opacity': 0.6 }, it.text ?? it.value));
    });
    return s;
  },

  /* ---------- 环形进度 ---------- */
  ring(host, pct, cfg = {}) {
    const S = cfg.size || 62, r = S / 2 - 5, c = 2 * Math.PI * r;
    const s = this.svg(host, S, S);
    s.setAttribute('height', S);
    s.appendChild(this.el('circle', { cx: S / 2, cy: S / 2, r, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.12, 'stroke-width': 6 }));
    s.appendChild(this.el('circle', {
      cx: S / 2, cy: S / 2, r, fill: 'none', stroke: cfg.color || '#378ADD', 'stroke-width': 6,
      'stroke-dasharray': `${c * Math.min(1, pct)} ${c}`, 'stroke-linecap': 'round',
      transform: `rotate(-90 ${S / 2} ${S / 2})`
    }));
    s.appendChild(this.el('text', { x: S / 2, y: S / 2 + 4, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 500, fill: 'currentColor' }, cfg.text || Math.round(pct * 100) + '%'));
    return s;
  },

  /* ---------- 迷你柱（Agent 收益等） ---------- */
  spark(host, data, cfg = {}) {
    const W = cfg.w || 90, H = cfg.h || 24;
    const s = this.svg(host, W, H);
    const max = Math.max(1, ...data);
    const bw = W / data.length - 1.5;
    data.forEach((v, i) => {
      s.appendChild(this.el('rect', {
        x: i * (bw + 1.5), y: H - (v / max) * (H - 2), width: bw, height: Math.max(1, (v / max) * (H - 2)),
        rx: 1, fill: cfg.color || '#378ADD', 'fill-opacity': 0.3 + 0.7 * (v / max)
      }));
    });
    return s;
  }
};
