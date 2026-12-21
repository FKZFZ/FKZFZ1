/* ============================================================
 * wuhanmap.js — 武汉景点分布图（高德 JS API 真实地图）
 * ------------------------------------------------------------
 * 功能：
 *   1) 以武汉为中心渲染高德底图（合规地图源，坐标系 GCJ-02）
 *   2) 6 个景点内联 SVG marker（编号 + 印章字），当前景点高亮
 *   3) 点击 marker 切换景点；切换后地图飞行（setZoomAndCenter）定位
 *   4) 若已定位成功，叠加"我的位置"marker
 *   5) 无 Key / 断网 / 加载失败 → 降级为静态 SVG 示意图并如实标注
 * 注意：不在本文件内嵌任何 Key，Key 由 AMAP_CONFIG / amap.js 统一管理。
 * ============================================================ */
window.AF = window.AF || {};

(function () {
  const NS = 'http://www.w3.org/2000/svg';

  /* 内联 SVG marker：水滴形 + 编号 + 主题色 */
  function markerHtml(spot, idx, active) {
    const c = active ? '#C0392B' : '#C96F3B';
    const bg = active ? '#FFF3E4' : '#FFFDF8';
    const svg = `<svg xmlns="${NS}" width="34" height="46" viewBox="0 0 34 46">
      <path d="M17 45C17 45 32 28.5 32 16.5C32 8 25.3 1.5 17 1.5C8.7 1.5 2 8 2 16.5C2 28.5 17 45 17 45Z"
        fill="${c}" stroke="${bg}" stroke-width="2"/>
      <circle cx="17" cy="16.5" r="10.5" fill="${bg}"/>
      <text x="17" y="21" text-anchor="middle" font-size="13" font-weight="700"
        fill="${c}" font-family="KaiTi,STKaiti,serif">${spot.seal}</text>
    </svg>`;
    return `<div class="wmap-pin ${active ? 'act' : ''}" data-sid="${spot.id}" title="${spot.name}">
      ${svg}<span class="wmap-plabel">${spot.name}</span></div>`;
  }

  const WuhanMap = {
    map: null,
    markers: {},
    locMarker: null,
    ready: false,
    degraded: false,
    current: null,
    S: null,

    init(hostId, S) {
      this.S = S;
      this.hostId = hostId;
      this.host = document.getElementById(hostId);
      if (!this.host) return;
      this.current = S.spotId;
      /* 容器高度必须固定，否则地图不渲染 */
      this.tryLoad();
    },

    async tryLoad() {
      const svc = AF.AMapSvc;
      if (navigator.onLine === false || !svc.hasKey()) {
        this.renderFallback(navigator.onLine === false ? '当前离线，展示静态示意位置图' : '未配置高德 Key，展示静态示意位置图');
        return;
      }
      try {
        const AMap = await svc.loadJsApi();
        this.build(AMap);
      } catch (e) {
        console.warn('[wuhanmap]', e.message);
        this.renderFallback('高德地图加载失败（' + e.message + '），展示静态示意位置图');
      }
    },

    build(AMap) {
      this.AMap = AMap;
      const c = AF.WUHAN_CENTER;
      this.host.innerHTML = '';
      const div = document.createElement('div');
      div.style.cssText = 'width:100%;height:100%';
      this.host.appendChild(div);

      this.map = new AMap.Map(div, {
        zoom: c.zoom,
        center: [c.lng, c.lat],
        viewMode: '2D',
        mapStyle: 'amap://styles/whitesmoke',
        features: ['bg', 'road', 'building', 'point']
      });
      this.map.addControl(new AMap.Scale({ position: 'LB' }));

      /* 景点 marker */
      AF.SPOTS.forEach((sp, i) => {
        const m = new AMap.Marker({
          position: [sp.lng, sp.lat],
          content: markerHtml(sp, i, sp.id === this.current),
          offset: new AMap.Pixel(-17, -46),
          zIndex: sp.id === this.current ? 130 : 110,
          title: sp.name
        });
        m.on('click', () => {
          window.__switchSpot(sp.id);
        });
        this.markers[sp.id] = m;
        this.map.add(m);
      });

      /* 我的位置 marker（若定位成功） */
      const cache = svc_cache();
      if (cache && cache.location) this.showMyLocation(cache.location);

      this.ready = true;
      this.degraded = false;
      this.host.classList.remove('degraded');
      /* 初始展示全市视野（6 景点一览）；点击切换后才飞行到景点 */
      this.map.setZoomAndCenter(c.zoom, [c.lng, c.lat], true);
      this.updateMarkerStyles();
    },

    /* 只更新 marker 高亮样式，不移动视野 */
    updateMarkerStyles() {
      Object.keys(this.markers).forEach(id => {
        const m = this.markers[id];
        const s = AF.spotById(id);
        const idx = AF.SPOTS.indexOf(s);
        m.setContent(markerHtml(s, idx, id === this.current));
        if (m.setzIndex) m.setzIndex(id === this.current ? 130 : 110);
      });
    },

    /* marker 高亮切换 + 地图飞行 */
    focusSpot(spotId, instant) {
      this.current = spotId;
      const sp = AF.spotById(spotId);
      if (!this.ready || !this.map) {
        /* 降级态：按当前景点重绘示意图（高亮半径与标签样式需要重算） */
        if (this.degraded) this.renderFallback(this._fbNote || '未配置高德 Key，展示静态示意位置图');
        return;
      }
      Object.keys(this.markers).forEach(id => {
        const m = this.markers[id];
        const s = AF.spotById(id);
        const idx = AF.SPOTS.indexOf(s);
        m.setContent(markerHtml(s, idx, id === spotId));
        m.setzIndex && m.setzIndex(id === spotId ? 130 : 110);
      });
      if (instant) this.map.setZoomAndCenter(sp.zoom, [sp.lng, sp.lat], true);
      else this.map.setZoomAndCenter(sp.zoom, [sp.lng, sp.lat], false, 600);
    },

    showMyLocation(loc) {
      if (!this.ready || !this.map) return;
      if (this.locMarker) this.map.remove(this.locMarker);
      const svg = `<svg xmlns="${NS}" width="22" height="22" viewBox="0 0 22 22">
        <circle cx="11" cy="11" r="9" fill="#378ADD" fill-opacity="0.18"/>
        <circle cx="11" cy="11" r="5.2" fill="#378ADD" stroke="#fff" stroke-width="2"/></svg>`;
      this.locMarker = new this.AMap.Marker({
        position: [loc.lng, loc.lat],
        content: `<div class="wmap-me" title="我的位置：${loc.address || ''}">${svg}</div>`,
        offset: new this.AMap.Pixel(-11, -11),
        zIndex: 140
      });
      this.map.add(this.locMarker);
    },

    /* ---------- 降级：静态 SVG 示意位置图（相对位置示意，非精确地理） ---------- */
    renderFallback(note) {
      this.ready = false;
      this.degraded = true;
      this._fbNote = note;   /* 记住降级原因，切换景点重绘时沿用 */
      this.host.classList.add('degraded');
      const W = 760, H = 430;
      /* 把 6 景点经纬度线性映射到画布（示意相对方位） */
      const lngs = AF.SPOTS.map(s => s.lng), lats = AF.SPOTS.map(s => s.lat);
      const minX = Math.min(...lngs), maxX = Math.max(...lngs);
      const minY = Math.min(...lats), maxY = Math.max(...lats);
      const X = lng => 90 + (lng - minX) / Math.max(1e-6, maxX - minX) * (W - 180);
      const Y = lat => H - 80 - (lat - minY) / Math.max(1e-6, maxY - minY) * (H - 160);

      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block">`;
      /* 长江示意（粗线）+ 汉江（细线） */
      s += `<path d="M-10,300 C140,280 240,210 380,205 C520,200 620,240 770,225" fill="none" stroke="#BCD4E6" stroke-width="26" stroke-linecap="round" opacity=".8"/>`;
      s += `<path d="M330,-10 C325,80 350,150 380,205" fill="none" stroke="#BCD4E6" stroke-width="14" stroke-linecap="round" opacity=".7"/>`;
      s += `<text x="530" y="244" font-size="12" fill="#7E9BB5">长江</text>`;
      s += `<text x="300" y="70" font-size="11" fill="#7E9BB5">汉江</text>`;
      s += `<text x="150" y="140" font-size="12" fill="#A9936F">汉阳</text>`;
      s += `<text x="430" y="150" font-size="12" fill="#A9936F">汉口</text>`;
      s += `<text x="420" y="330" font-size="12" fill="#A9936F">武昌</text>`;

      /* 先算坐标：户部巷与黄鹤楼经纬度只差 0.2 公里，示意图上必然重叠，需错开并画引线 */
      const pts = AF.SPOTS.map(sp => ({ sp, x: X(sp.lng), y: Y(sp.lat) }));
      const placed = [];
      pts.forEach(p => {
        p.ox = p.x; p.oy = p.y;
        const hit = placed.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 28);
        if (hit) { p.x += 36; p.y -= 24; p.shifted = true; }
        placed.push({ x: p.x, y: p.y });
      });

      pts.forEach(({ sp, x, y, ox, oy, shifted }) => {
        const act = sp.id === this.current;
        if (shifted) {
          s += `<line x1="${ox}" y1="${oy}" x2="${x}" y2="${y}" stroke="#C96F3B" stroke-width="1.2" stroke-dasharray="3 3" opacity=".75"/>`;
          s += `<circle cx="${ox}" cy="${oy}" r="2.5" fill="#C96F3B" opacity=".75"/>`;
        }
        s += `<g class="fb-pin ${act ? 'act' : ''}" data-sid="${sp.id}" style="cursor:pointer">
          <circle cx="${x}" cy="${y}" r="${act ? 15 : 11}" fill="${act ? '#C0392B' : '#C96F3B'}" stroke="#FFFDF8" stroke-width="2.5"/>
          <text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="${act ? 13 : 11}" fill="#FFF6EA" font-family="KaiTi,STKaiti,serif" font-weight="700">${sp.seal}</text>
          <text x="${x}" y="${y + (act ? 32 : 27)}" text-anchor="middle" font-size="11.5" fill="${act ? '#A85626' : '#6E5B41'}" font-weight="${act ? 600 : 400}">${sp.name}</text>
        </g>`;
      });
      s += `<text x="14" y="${H - 10}" font-size="10.5" fill="#A9936F">位置示意（非精确地理）· ${note || ''}</text>`;
      s += `</svg>`;
      this.host.innerHTML = s;
      this.host.querySelectorAll('.fb-pin').forEach(el => {
        el.addEventListener('click', () => window.__switchSpot(el.dataset.sid));
      });
    }
  };

  function svc_cache() { return AF.AMapSvc ? AF.AMapSvc._cache : null; }

  AF.WuhanMap = WuhanMap;

  /* 定位完成后叠加"我的位置"（由 amap 加载回调触发） */
  const _origGetFull = AF.AMapSvc.getFull.bind(AF.AMapSvc);
  AF.AMapSvc.getFull = async function (force) {
    const out = await _origGetFull(force);
    if (out && out.location && WuhanMap.ready) WuhanMap.showMyLocation(out.location);
    return out;
  };
})();
