/* ============================================================
 * ui.js — 视图渲染层（武汉多景点 · 主题化版）
 * 只读状态渲染，不写业务逻辑。按页面拆分渲染函数，renderAll 全量刷新。
 * 新增：renderPortal（武汉总览）/ renderSpot（景点详情）/
 *       applySpotChrome（顶栏品牌与切换器）/ renderEventChips / rebuildMaps
 * ============================================================ */
window.AF = window.AF || {};

(function () {

  /* ---------- 主题 hero 装饰（按主题注入不同的水墨/图形纹样） ---------- */
  const HERO_DECO = {
    /* 古风：飞檐楼阁剪影 + 云纹 */
    gufeng: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <path d="M30,200 Q60,180 90,200 T150,200 T210,200 T270,200 T330,200" fill="none" stroke="#C9A227" stroke-opacity=".35" stroke-width="1.5"/>
      <path d="M90,190 L90,140 M250,190 L250,140" stroke="#A63A2A" stroke-opacity=".25" stroke-width="2"/>
      <g fill="none" stroke="#A63A2A" stroke-opacity=".4" stroke-width="2" stroke-linecap="round">
        <path d="M110,140 L170,96 L230,140"/>
        <path d="M100,142 Q95,138 92,132 M240,142 Q245,138 248,132"/>
        <path d="M124,116 L170,82 L216,116"/>
        <path d="M140,96 L170,74 L200,96"/>
        <path d="M170,74 L170,58 M163,62 L177,62"/>
      </g>
      <g fill="none" stroke="#C9A227" stroke-opacity=".3" stroke-width="1.4">
        <path d="M20,90 Q40,78 60,90 Q40,102 20,90 Z"/>
        <path d="M52,64 Q70,54 88,64 Q70,74 52,64 Z"/>
        <path d="M268,60 Q290,48 312,60 Q290,72 268,60 Z"/>
      </g>
    </svg>`,
    /* 生态：湖岸线 + 芦苇 + 飞鸟 */
    eco: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <path d="M0,150 Q80,130 160,148 T340,140 L340,220 L0,220 Z" fill="#3E8E6E" fill-opacity=".10"/>
      <path d="M0,165 Q90,148 180,165 T340,158" fill="none" stroke="#5FA98B" stroke-opacity=".5" stroke-width="1.6"/>
      <path d="M20,180 Q100,166 190,181 T330,174" fill="none" stroke="#7FBFA2" stroke-opacity=".35" stroke-width="1.2"/>
      <g stroke="#5F8E4A" stroke-opacity=".55" stroke-width="1.8" fill="none" stroke-linecap="round">
        <path d="M280,150 Q278,110 286,86"/><path d="M286,86 q6,-8 2,-14"/>
        <path d="M296,150 Q296,118 302,98"/><path d="M302,98 q5,-7 1,-12"/>
        <path d="M264,150 Q262,124 266,106"/>
      </g>
      <g fill="none" stroke="#3E8E6E" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round">
        <path d="M70,60 q10,-9 20,0 q10,-9 20,0"/>
        <path d="M120,42 q8,-7 16,0 q8,-7 16,0"/>
      </g>
      <circle cx="250" cy="46" r="16" fill="#E8C33C" fill-opacity=".28"/>
    </svg>`,
    /* 文博：青铜编钟 + 雷纹边框 */
    wenbo: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" stroke="#B0873C" stroke-opacity=".4" stroke-width="1.6">
        <rect x="238" y="30" width="80" height="80" rx="6"/>
        <rect x="250" y="42" width="56" height="56" rx="4"/>
        <path d="M262,54 h32 v32 h-32 z M270,62 h16 v16 h-16 z"/>
      </g>
      <g stroke="#2F6B5E" stroke-opacity=".5" stroke-width="2" fill="#2F6B5E" fill-opacity=".08">
        <path d="M96,66 h56 l-6,10 h-44 z"/>
        <path d="M100,76 q-8,34 24,50 q32,-16 24,-50"/>
        <circle cx="112" cy="104" r="3.4"/><circle cx="124" cy="112" r="3.4"/><circle cx="136" cy="104" r="3.4"/>
        <path d="M106,88 h36"/>
      </g>
      <g stroke="#8C2F22" stroke-opacity=".35" stroke-width="1.6" fill="none">
        <path d="M190,66 h44 l-5,8 h-34 z"/>
        <path d="M193,74 q-6,27 19,40 q25,-13 19,-40"/>
      </g>
      <path d="M40,180 H300" stroke="#B0873C" stroke-opacity=".3" stroke-width="1.4"/>
      <path d="M40,190 q10,-8 20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0 t20,0" fill="none" stroke="#B0873C" stroke-opacity=".25" stroke-width="1.2"/>
    </svg>`,
    /* 市井：灯笼串 + 热气 + 招幌 */
    market: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <path d="M0,36 Q170,74 340,30" fill="none" stroke="#A93520" stroke-opacity=".45" stroke-width="2"/>
      <g>
        <g transform="translate(70,52)"><path d="M0,-10 v10" stroke="#8A5A2B" stroke-width="1.6"/><ellipse rx="15" ry="19" fill="#C8452B" fill-opacity=".8"/><path d="M-9,-13 h18 M-9,13 h18" stroke="#E0A32E" stroke-width="2.4"/><path d="M0,19 v9 M-3,28 h6" stroke="#E0A32E" stroke-width="1.6"/></g>
        <g transform="translate(150,68)"><path d="M0,-10 v10" stroke="#8A5A2B" stroke-width="1.6"/><ellipse rx="13" ry="16" fill="#C8452B" fill-opacity=".66"/><path d="M-8,-11 h16 M-8,11 h16" stroke="#E0A32E" stroke-width="2.2"/><path d="M0,16 v8" stroke="#E0A32E" stroke-width="1.5"/></g>
        <g transform="translate(232,58)"><path d="M0,-10 v10" stroke="#8A5A2B" stroke-width="1.6"/><ellipse rx="15" ry="19" fill="#C8452B" fill-opacity=".8"/><path d="M-9,-13 h18 M-9,13 h18" stroke="#E0A32E" stroke-width="2.4"/><path d="M0,19 v9" stroke="#E0A32E" stroke-width="1.6"/></g>
      </g>
      <g fill="none" stroke="#8B6C48" stroke-opacity=".5" stroke-width="1.8" stroke-linecap="round">
        <path d="M96,190 q-8,-16 4,-26 q12,-10 4,-26"/>
        <path d="M124,190 q-8,-14 4,-24 q10,-9 4,-22"/>
        <path d="M152,190 q-8,-16 4,-26 q12,-10 4,-24"/>
      </g>
      <g stroke="#A93520" stroke-opacity=".4" stroke-width="1.8">
        <path d="M226,120 v70 M226,120 h56 v16 h-56 M282,136 v54"/>
        <path d="M234,150 h40 M234,162 h40 M234,174 h28"/>
      </g>
    </svg>`,
    /* 江景：大江 + 桥拱 + 帆影 */
    river: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <path d="M0,120 H340" stroke="#2E6E8E" stroke-opacity=".5" stroke-width="2.4"/>
      <g fill="none" stroke="#2E6E8E" stroke-opacity=".55" stroke-width="2.2">
        <path d="M30,120 Q60,88 90,120 M90,120 Q120,88 150,120 M150,120 Q180,88 210,120 M210,120 Q240,88 270,120 M270,120 Q300,88 330,120"/>
        <path d="M60,120 v26 M120,120 v26 M180,120 v26 M240,120 v26 M300,120 v26"/>
      </g>
      <path d="M0,168 Q85,152 170,168 T340,160" fill="none" stroke="#5C94AE" stroke-opacity=".4" stroke-width="1.6"/>
      <path d="M0,186 Q85,172 170,186 T340,178" fill="none" stroke="#85AFC4" stroke-opacity=".3" stroke-width="1.3"/>
      <g fill="#D07A3E" fill-opacity=".55">
        <path d="M84,96 L96,60 L100,96 Z"/>
        <path d="M228,100 L238,70 L242,100 Z"/>
      </g>
      <circle cx="292" cy="52" r="15" fill="#D07A3E" fill-opacity=".3"/>
    </svg>`,
    /* 禅意：圆相 + 菩提叶 + 远山 */
    chan: `<svg viewBox="0 0 340 220" xmlns="http://www.w3.org/2000/svg">
      <circle cx="230" cy="90" r="62" fill="none" stroke="#A8782C" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" stroke-dasharray="330 60" transform="rotate(-60 230 90)"/>
      <g fill="none" stroke="#8C6220" stroke-opacity=".4" stroke-width="2" stroke-linecap="round">
        <path d="M70,140 q26,-46 52,0"/>
        <path d="M110,140 q20,-36 40,0"/>
        <path d="M62,140 h96"/>
      </g>
      <g stroke="#A8782C" stroke-opacity=".5" stroke-width="1.8" fill="none">
        <path d="M150,200 q-6,-34 16,-52 q26,10 14,44 q-8,20 -30,8 z"/>
        <path d="M166,148 q-4,26 -12,44"/>
      </g>
      <path d="M0,170 Q90,158 170,170 T340,164" fill="none" stroke="#B08A3E" stroke-opacity=".25" stroke-width="1.3"/>
    </svg>`
  };

  /* ---------- 景点天气徽章 ---------- */
  function wxBadgeHtml(svc) {
    if (!svc || !svc.hasKey()) return { cls: 'tag warn', txt: '未配置 Key · 仿真' };
    return { cls: 'tag live', txt: '高德实时' };
  }

  /* ---------- 游玩项目标签 → 特色图标映射 ---------- */
  /* 按标签语义挑选线性图标；未命中时回落到通用「星标/罗盘」，保证每行都有图形语言。 */
  const TAG_ICON = {
    '必打卡': 'star', '打卡': 'star', '必看': 'star', '镇馆之宝': 'star', '必吃': 'bowl',
    '摄影': 'camera', '江景': 'waves', '登高': 'mountain', '漫步': 'route', '园林': 'leaf',
    '清幽': 'leaf', '亲子': 'users', '运动': 'bike', '演艺': 'music', '文创': 'gift',
    '古迹': 'landmark', '文博': 'landmark', '常设': 'landmark', '民俗': 'bell',
    '中轴': 'landmark', '素斋': 'bowl', '排队王': 'bowl', '本地味': 'bowl'
  };
  function hlIconOf(tag) {
    return AF.I(TAG_ICON[tag] || 'star', 17);
  }

  AF.UI = {
    $: id => document.getElementById(id),
    esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),

    init(S) {
      this.S = S;
      this.rebuildMaps(S);
      this.renderSources(S);
      this.renderDesign(S);
      this.renderZoneChips(S);
      this.renderPersonas(S);
      this.renderAdvisor(S);
      this.bindSpotSwitcher(S);
      this.bindSpotBar(S);
      this.bindSpotWxRefresh(S);
      this.bindPortalMapReset();
    },

    /* 行程被外部（AI 顾问）改写后的回调 */
    onPlanChanged(S) {
      this.renderTrip(S);
      this.renderRiskMap(S);
      this.renderSpot(S);
    },

    /* ---------------- 地图实例（切景点时重建） ---------------- */
    rebuildMaps(S) {
      S.map = new AF.MapView(this.$('mapHost'), id => { S.selected = id; this.renderAll(S); });
      S.riskMap = new AF.MapView(this.$('riskMapHost'), id => { S.selected = id; this.renderAll(S); });
      S.spotMap = new AF.MapView(this.$('spotMapHost'), id => { S.selected = id; this.renderAll(S); });
      const spotHeat = this.$('spotHeat');
      if (spotHeat) spotHeat.onchange = () => this.renderSpot(S);
    },

    /* ---------------- 顶栏品牌（随景点） ---------------- */
    applySpotChrome(S) {
      const cfg = AF.CFG;
      this.$('logoSeal').textContent = cfg.seal;
      this.$('spotSwSeal').textContent = cfg.seal;
      this.$('spotSwName').textContent = cfg.name;
      this.$('spotSwTheme').textContent = `${cfg.district} · ${cfg.themeName}主题`;
      /* 下拉菜单 */
      const menu = this.$('spotSwMenu');
      menu.innerHTML = AF.SPOTS.map(sp => `
        <button class="sm-item ${sp.id === S.spotId ? 'on' : ''}" data-sid="${sp.id}" role="menuitem">
          <span class="sm-seal">${sp.seal}</span>
          <span class="sm-tt"><b>${sp.name}</b><i>${sp.district} · ${sp.themeName}</i></span>
          <span class="sm-go">切换 ›</span>
        </button>`).join('');
      menu.querySelectorAll('.sm-item').forEach(el => {
        el.onclick = () => {
          this.$('spotSwitcher').classList.remove('open');
          if (el.dataset.sid !== S.spotId) window.__switchSpot(el.dataset.sid);
        };
      });
      /* 页面副标题带上景点名 */
      const rs = this.$('riskPageSub');
      if (rs) rs.textContent = `${cfg.name}：分区拥堵分级、触顶倒计时、告警推送与系统处置动态。`;
      const ts = this.$('tripPageSub');
      if (ts) ts.textContent = `在${cfg.name}内按人群画像与实时客流生成游览动线：避开拥堵、贴合天气、串起餐饮，每 15 分钟自动重算。`;
      /* 详情页 chips */
      this.$('spotChips').innerHTML = AF.SPOTS.map(sp => `
        <button class="spotchip ${sp.id === S.spotId ? 'on' : ''}" data-sid="${sp.id}">
          <span class="sc-seal">${sp.seal}</span>${sp.name}
        </button>`).join('');
      this.$('spotChips').querySelectorAll('.spotchip').forEach(el => {
        el.onclick = () => { if (el.dataset.sid !== S.spotId) window.__switchSpot(el.dataset.sid); };
      });
    },

    bindSpotSwitcher(S) {
      const sw = this.$('spotSwitcher');
      const btn = this.$('spotSwBtn');
      btn.onclick = e => {
        e.stopPropagation();
        const open = sw.classList.toggle('open');
        btn.setAttribute('aria-expanded', open);
      };
      document.addEventListener('click', e => {
        if (!sw.contains(e.target)) { sw.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
      });
    },

    bindSpotBar() { /* chips 在 applySpotChrome 内绑定 */ },

    bindSpotWxRefresh(S) {
      const btn = this.$('spotWxRefresh');
      if (!btn) return;
      btn.onclick = () => {
        btn.disabled = true; btn.textContent = '获取中…';
        AF.AMapSvc.spotWeather(AF.CFG.adcode).then(() => this.renderSpot(S))
          .catch(e => console.warn('[amap:spotwx]', e.message))
          .finally(() => { btn.disabled = false; btn.textContent = '刷新'; });
      };
    },

    bindPortalMapReset() {
      const btn = this.$('portalMapReset');
      if (!btn) return;
      btn.onclick = () => {
        const m = AF.WuhanMap;
        if (m && m.ready && m.map) {
          const c = AF.WUHAN_CENTER;
          m.map.setZoomAndCenter(c.zoom, [c.lng, c.lat], false, 500);
        }
      };
    },

    /* ---------------- 场景注入按钮（按景点 events） ---------------- */
    renderEventChips(S, injectEvent) {
      const host = this.$('evChips');
      if (!host) return;
      const LABEL = { storm: '暴雨突袭', surge: '团队大巴涌入', show: null, road: '进场道路事故', ride: null };
      host.innerHTML = '';
      (AF.CFG.events || []).forEach(ev => {
        const b = document.createElement('button');
        b.className = 'chip';
        b.textContent = LABEL[ev.ev] || ev.title || ev.ev;
        b.onclick = () => injectEvent(ev, b);
        host.appendChild(b);
      });
    },

    /* ---------------- 数据源健康 ---------------- */
    renderSources(S) {
      const host = this.$('srchealth');
      if (!host) return;
      host.innerHTML = '';
      AF.CFG.sources.forEach(s => {
        const bad = S.degraded && S.degraded[s.id];
        const d = document.createElement('i');
        d.className = 'srcdot' + (bad ? ' bad' : (s.trust < 0.85 ? ' warn' : ''));
        d.title = `${s.name} · ${s.freq} · 时延 ${s.latency}s · 可信度 ${AF.util.pct(s.trust)}`;
        host.appendChild(d);
      });
      const t = document.createElement('span');
      t.className = 'txt';
      t.textContent = S.degraded ? '数据降级中' : '6 源在线 · 融合时延 <1.2s';
      host.appendChild(t);
    },

    /* ---------------- 顶栏 ---------------- */
    renderTopbar(S) {
      this.$('clock').textContent = AF.util.hhmm(S.sim.minute);
      const m = S.sim.minute;
      const closeMin = AF.CFG.closeMin;
      const phase = m < 510 ? '入园高峰' : m < 720 ? '园内高峰' : m < 840 ? '午后 · 出园启动' : m < closeMin - 60 ? '出园高峰' : '闭园清场';
      this.$('phase').textContent = phase;
      const w = S.sim.history.length ? S.sim.history[S.sim.history.length - 1].weather : { temp: 0, rain: 0, wind: 0, vis: 12 };
      const d = AF.Advisor.wxDesc(w);
      this.$('tbWeather').innerHTML = `${AF.I(d.icon, 14)} <b>${w.temp.toFixed(0)}°C</b> ${w.rain > 0.4 ? '有雨' : '舒适'}`;
      const wl = `天气 ${w.temp.toFixed(0)}°C · 雨强 ${w.rain.toFixed(1)} mm/h · 能见度 ${Math.round(w.vis)} km`;
      this.$('weatherLine').textContent = wl;
      this.$('riskWeatherLine').textContent = wl;
      const swl = this.$('spotWeatherLine');
      if (swl) swl.textContent = wl;
    },

    /* ---------------- 天气小时条 ---------------- */
    wxHourStrip(host, S, markNow) {
      if (!host) return;
      host.innerHTML = '';
      /* 「现在」对齐本机真实时钟（演示仿真时钟仅用于园区推演，不用于对外报时） */
      const nowH = (AF.Trip ? AF.Trip.realMinute() : S.sim.minute) / 60;
      /* 只标记最近的一个小时格，避免半点时两格同时显示「现在」 */
      let nowIdx = -1, bestD = 0.75;
      AF.CFG.weather.forEach((w, i) => {
        const d = Math.abs(w.h - nowH);
        if (d < bestD) { bestD = d; nowIdx = i; }
      });
      AF.CFG.weather.forEach((w, i) => {
        const d = AF.Advisor.wxDesc(w);
        const cell = document.createElement('div');
        const isNow = markNow && i === nowIdx;
        cell.className = 'hcell' + (isNow ? ' now' : '') + (w.rain >= 2 ? ' rainy' : '');
        cell.innerHTML = `
          <div class="hh">${isNow ? '现在' : w.h + ':00'}</div>
          <div class="hi">${AF.I(d.icon, 20)}</div>
          <div class="ht">${w.temp.toFixed(0)}°</div>
          <div class="hr ${w.rain >= 0.4 ? 'on' : ''}">${w.rain >= 0.4 ? w.rain.toFixed(1) + 'mm' : '无雨'}</div>`;
        host.appendChild(cell);
      });
    },

    /* ---------------- 武汉总览（门户） ---------------- */
    renderPortal(S) {
      const cfg = AF.CFG;
      /* 门户 hero 印章水印随当前景点 */
      const pwm = this.$('portalWm');
      if (pwm) pwm.textContent = cfg.seal;
      /* || 0 兜底：任何"旧仿真 + 新配置"的过渡窗口都不会画出 NaN */
      const total = cfg.zones.reduce((s, z) => s + (S.sim.occ[z.id] || 0), 0);
      const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
      const ratio = total / capSum;
      const lv = AF.Risk.level(ratio);
      const w = S.sim.history.length ? S.sim.history[S.sim.history.length - 1].weather : AF.interpWeather(S.sim.minute);
      const d = AF.Advisor.wxDesc(w);
      const hot = S.risk.rows.filter(r => r.ratio >= 1.0);

      this.$('portalTitle').textContent = `武汉主要景点，一图看清`;
      let sub;
      if (hot.length >= 3) {
        sub = `当前查看「${cfg.name}」：园区较拥挤，${hot.length} 个分区拥堵，建议错峰出行，或在上方切换到其它景点。`;
      } else if (w.rain >= 2) {
        sub = `当前查看「${cfg.name}」：${d.cond}天气（${w.temp.toFixed(0)}°C），优先室内路线，出行前记得带伞。`;
      } else {
        sub = `当前查看「${cfg.name}」：${w.temp.toFixed(0)}°C · ${d.cond}，负载 ${AF.util.pct(ratio)}（${lv.name}）。点击地图标记或右侧列表自由切换景点。`;
      }
      this.$('portalSub').textContent = sub;

      /* 门户天气卡：优先高德实时（定位城市或当前景点 adcode），否则仿真 */
      const svc = AF.AMapSvc;
      const spotWx = svc.getSpotWeather(cfg.adcode);
      const cache = svc._cache;
      const liveWx = spotWx || (cache && cache.status !== 'fallback' ? cache.weather : null);
      const badge = this.$('portalWxBadge');
      if (liveWx && !liveWx._sim) {
        badge.className = 'tag live'; badge.textContent = spotWx ? `高德实时 · ${cfg.name}` : '高德实时';
        this.$('portalWxCity').textContent = spotWx ? cfg.name : (cache.location ? (cache.location.city || '武汉') : '武汉');
        this.$('portalWxTemp').textContent = liveWx.temperature + '°';
        this.$('portalWxCond').textContent = liveWx.weather;
        this.$('portalWxFacts').textContent = `湿度 ${liveWx.humidity}% · ${liveWx.windDirection}风 ${liveWx.windPower}`;
        this.$('portalWxUpdate').textContent = `高德发布 ${liveWx.reportTime}`;
        this.$('portalWxIcon').innerHTML = AF.I(this.wxIconOf(liveWx.weather), 40);
      } else {
        badge.className = 'tag warn'; badge.textContent = '仿真数据';
        this.$('portalWxCity').textContent = cfg.name;
        this.$('portalWxTemp').textContent = w.temp.toFixed(0) + '°';
        this.$('portalWxCond').textContent = d.cond;
        this.$('portalWxFacts').textContent = `风 ${w.wind.toFixed(0)} 级 · 能见度 ${Math.round(w.vis)} km`;
        this.$('portalWxUpdate').textContent = `仿真时刻 ${AF.util.hhmm(S.sim.minute)}`;
        this.$('portalWxIcon').innerHTML = AF.I(d.icon, 40);
      }

      /* 速览卡 */
      this.$('pOcc').innerHTML = `${AF.util.int(total)}<small>人</small>`;
      this.$('pOccD').textContent = `${cfg.name} · 舒适容量 ${AF.util.int(capSum)} · 负载 ${AF.util.pct(ratio)}（${lv.name}）`;
      this.$('pIn').innerHTML = `${AF.util.int(S.sim.totalIn)}<small>人</small>`;
      this.$('pInD').textContent = `累计出园 ${AF.util.int(S.sim.totalOut)} 人`;
      const maxQ = S.dining.length ? Math.max(...S.dining.map(x => x.wait)) : 0;
      const minD = S.dining.slice().sort((a, b) => a.wait - b.wait)[0];
      this.$('pQueue').innerHTML = `${maxQ}<small>分钟</small>`;
      this.$('pQueueD').textContent = minD ? `最短：${minD.name} ${minD.wait}′` : '—';
      this.$('pHot').innerHTML = `${hot.length}<small>个</small>`;
      this.$('pHotD').textContent = hot.length ? hot.slice(0, 2).map(r => r.name).join('、') + (hot.length > 2 ? ' 等' : '') : '全部分区舒适';

      /* 景点列表（含各自态势摘要：当前景点用实时数据，其它景点给出静态画像） */
      const host = this.$('portalSpotList');
      host.innerHTML = AF.SPOTS.map(sp => {
        const on = sp.id === S.spotId;
        let right;
        if (on) {
          right = `<div class="sr-r">
            <b>${AF.util.int(total)}</b><i>人在园</i>
            <div><span class="sr-lv" style="color:${lv.color};border-color:${lv.color}55;background:${lv.color}14">${lv.name}</span></div>
          </div>`;
        } else {
          right = `<div class="sr-r"><b>切换</b><i>${sp.themeName}</i></div>`;
        }
        return `<button class="spotrow ${on ? 'on' : ''}" data-sid="${sp.id}">
          <span class="sr-seal">${sp.seal}</span>
          <span>
            <span class="sr-nm">${sp.name}<span class="sr-theme">${sp.tagline}</span></span>
            <span class="sr-d">${sp.district} · ${sp.level}${on ? ' · 正在查看' : ''}</span>
          </span>
          ${right}
        </button>`;
      }).join('');
      host.querySelectorAll('.spotrow').forEach(el => {
        el.onclick = () => window.__switchSpot(el.dataset.sid);
      });

      /* 天气条 */
      this.$('portalWxSpotName').textContent = cfg.name;
      this.wxHourStrip(this.$('portalWxStrip'), S, true);
      const nowHr = Math.floor((AF.Trip ? AF.Trip.realMinute() : S.sim.minute) / 60);
      const rainSoon = cfg.weather.filter(x => x.h >= nowHr && x.rain >= 2);
      this.$('portalWxNote').textContent = rainSoon.length
        ? `提醒：${rainSoon[0].h}:00 起有较强降雨（最大 ${Math.max(...rainSoon.map(x => x.rain)).toFixed(1)} mm/h），户外项目将受影响。`
        : '今日无明显降雨过程，适宜户外游览。';

      /* 此刻留意 Top4 */
      const top = this.$('portalRiskTop');
      const rows = S.risk.rows.slice(0, 4);
      top.innerHTML = rows.map(r => `
        <div class="brief">
          <span class="bi" style="background:${r.level.color}1F;color:${r.level.color}">${r.ratio >= 1 ? AF.I('alert', 13) : '·'}</span>
          <span class="bt"><b>${r.name}</b> ${r.level.name}${r.tte ? ` · ${r.tte}′后触顶` : ''}</span>
          <span class="bv">${AF.util.pct(r.loadRatio)}</span>
        </div>`).join('') || '<p class="empty">暂无风险。</p>';

      /* 地图状态标注 */
      const msrc = this.$('portalMapSrc');
      if (msrc) {
        const wm = AF.WuhanMap;
        msrc.textContent = wm && wm.degraded ? '静态示意（高德不可用）' : '高德地图 · GCJ-02';
      }
    },

    /* 高德天气现象文字 → 图标 */
    wxIconOf(cond) {
      const s = String(cond || '');
      if (/雷/.test(s)) return 'storm';
      if (/暴雨|大雨/.test(s)) return 'storm';
      if (/中雨/.test(s)) return 'rain';
      if (/雨/.test(s)) return 'drizzle';
      if (/雪/.test(s)) return 'fog';
      if (/雾|霾/.test(s)) return 'fog';
      if (/阴/.test(s)) return 'fog';
      if (/多云/.test(s)) return 'cloudsun';
      return 'sun';
    },

    /* ---------------- 景点详情 ---------------- */
    renderSpotHero(S) {
      const cfg = AF.CFG;
      this.$('spotHeroDeco').innerHTML = HERO_DECO[cfg.theme] || '';
      const wm = this.$('spotHeroWm');
      if (wm) wm.textContent = cfg.seal;
      this.$('spotSeal').textContent = cfg.seal;
      this.$('spotName').textContent = cfg.name;
      this.$('spotEn').textContent = cfg.en;
      this.$('spotTagline').textContent = cfg.tagline;
      this.$('spotThemeName').textContent = cfg.themeName;
      this.$('spotDistrict').textContent = cfg.district;
      this.$('spotIntro').textContent = cfg.intro;
      this.$('spotMeta').innerHTML = `
        <span>${AF.I('pin', 13)} <b>${cfg.district}</b></span>
        <span>${AF.I('ticket', 13)} ${cfg.ticket}</span>
        <span>${AF.I('clock', 13)} ${cfg.openText}</span>
        <span>${AF.I('compass', 13)} ${cfg.level}</span>`;
      this.$('spotHighlights').innerHTML = cfg.highlights.map((h, i) => `
        <div class="hlrow">
          <span class="hl-no">${hlIconOf(h.tag)}<i class="hl-idx">${i + 1}</i></span>
          <span class="hl-b"><b>${h.name}</b><span class="hl-tag">${h.tag}</span><p>${h.desc}</p></span>
          <span class="hl-m"><b>${h.dur}</b>${h.indoor ? AF.I('home', 11) + ' 室内' : AF.I('sun', 11) + ' 户外'}</span>
        </div>`).join('');
    },

    renderSpot(S) {
      const cfg = AF.CFG;
      this.renderSpotHero(S);

      /* --- 实时天气（高德按 adcode） --- */
      const svc = AF.AMapSvc;
      const wx = svc.getSpotWeather(cfg.adcode);
      const badge = this.$('spotWxBadge');
      this.$('spotWxAdcode').textContent = `${cfg.district} / ${cfg.adcode}`;
      this.$('spotWxLngLat').textContent = `${cfg.lng.toFixed(5)}, ${cfg.lat.toFixed(5)}`;
      const w = S.sim.history.length ? S.sim.history[S.sim.history.length - 1].weather : AF.interpWeather(S.sim.minute);
      const d = AF.Advisor.wxDesc(w);
      if (wx) {
        badge.className = 'tag live'; badge.textContent = '高德实时';
        this.$('spotWxCond').textContent = wx.weather;
        this.$('spotWxTempHum').textContent = `${wx.temperature}°C / ${wx.humidity}%`;
        this.$('spotWxWind').textContent = `${wx.windDirection}风 ${wx.windPower}`;
        this.$('spotWxReport').textContent = wx.reportTime;
        this.$('spotWxNote').textContent = '';
        this.$('spotWxIcon').innerHTML = AF.I(this.wxIconOf(wx.weather), 34);
        this.$('spotWxTemp').textContent = wx.temperature + '°';
        this.$('spotHeroWxCond').textContent = wx.weather;
        this.$('spotWxFacts').textContent = `湿度 ${wx.humidity}% · ${wx.windDirection}风 ${wx.windPower}`;
      } else {
        badge.className = 'tag warn';
        badge.textContent = svc.hasKey() ? '天气降级 · 仿真' : '未配置 Key · 仿真';
        this.$('spotWxCond').textContent = d.cond + '（仿真）';
        this.$('spotWxTempHum').textContent = `${w.temp.toFixed(0)}°C / ${Math.round(60 + w.rain * 6)}%`;
        this.$('spotWxWind').textContent = `东南风 ≤${Math.max(1, Math.round(w.wind))} 级`;
        this.$('spotWxReport').textContent = `仿真时刻 ${AF.util.hhmm(S.sim.minute)}`;
        this.$('spotWxNote').textContent = svc.hasKey() ? '高德天气接口暂不可用，展示园区仿真天气。' : '配置高德 Key 后此处显示景点实时天气（详见 js/amap.js 头部说明）。';
        this.$('spotWxIcon').innerHTML = AF.I(d.icon, 34);
        this.$('spotWxTemp').textContent = w.temp.toFixed(0) + '°';
        this.$('spotHeroWxCond').textContent = d.cond;
        this.$('spotWxFacts').textContent = `风 ${w.wind.toFixed(0)} 级 · 能见度 ${Math.round(w.vis)} km`;
      }
      this.wxHourStrip(this.$('spotWxStrip'), S, true);
      const nowHr = Math.floor((AF.Trip ? AF.Trip.realMinute() : S.sim.minute) / 60);
      const rainSoon = cfg.weather.filter(x => x.h >= nowHr && x.rain >= 2);
      /* 出行分析面板（半小时粒度 + 可行性判断） */
      if (AF.Trip) AF.Trip.renderTripPanel(S);
      this.$('spotWxStripNote').textContent = rainSoon.length
        ? `提醒：${rainSoon[0].h}:00 前后有较强降雨，户外项目受影响。` : '今日无明显降雨，适宜游览。';

      /* --- 风险摘要 --- */
      const lv = S.risk.parkLevel;
      const tag = this.$('spotRiskTag');
      tag.textContent = `${cfg.name} · ${lv.name}`;
      tag.style.color = lv.color; tag.style.borderColor = lv.color + '55';
      const rows = S.risk.rows.slice(0, 4);
      this.$('spotRiskBody').innerHTML = rows.map(r => `
        <div class="brief">
          <span class="bi" style="background:${r.level.color}1F;color:${r.level.color}">${r.ratio >= 1 ? AF.I('alert', 13) : '·'}</span>
          <span class="bt"><b>${r.name}</b> ${r.level.name}${r.tte ? ` · ${r.tte}′后触顶` : ''}</span>
          <span class="bv">${AF.util.pct(r.loadRatio)}</span>
        </div>`).join('') || '<p class="empty">暂无风险。</p>';
      this.renderPolicies(S, this.$('spotPol'), null);

      /* --- 承载 --- */
      const total = cfg.zones.reduce((s, z) => s + (S.sim.occ[z.id] || 0), 0);
      const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
      const ratio = total / capSum;
      this.$('spotOcc').textContent = AF.util.int(total);
      this.$('spotOccSub').textContent = `舒适容量 ${AF.util.int(capSum)} 人 · 负载 ${AF.util.pct(ratio)}`;
      const ptag = this.$('spotParkTag');
      ptag.textContent = lv.name; ptag.style.color = lv.color; ptag.style.borderColor = lv.color + '55';
      AF.Chart.ring(this.$('spotRing'), Math.min(1, ratio), { color: lv.color, size: 76, text: Math.round(ratio * 100) + '%' });
      const fcTotal = S.fc.ticks.map((_, i) => cfg.zones.reduce((s, z) => s + (S.fc.zones[z.id][i] || 0), 0));
      const peak = Math.max(...fcTotal);
      const pk = fcTotal.indexOf(peak);
      this.$('spotOccFc').textContent = `未来 6h 峰值 ${AF.util.int(peak)} 人 @ ${AF.util.hhmm(S.fc.ticks[pk] || S.sim.minute)}`;
      this.$('spotIn').textContent = AF.util.int(S.sim.totalIn);
      this.$('spotOut').textContent = AF.util.int(S.sim.totalOut);
      this.$('spotHot').textContent = S.risk.rows.filter(r => r.ratio > 1.0).length;
      const maxQ = S.dining.length ? Math.max(...S.dining.map(x => x.wait)) : 0;
      this.$('spotQueue').textContent = maxQ + '′';

      /* --- 分区态势图 --- */
      const route = S.touristPlan ? S.touristPlan.stops.map(s => s.zoneId) : null;
      S.spotMap.showHeat = this.$('spotHeat').checked;
      S.spotMap.selected = S.selected;
      S.spotMap.update(S.sim, S.risk, route);
      this.$('spotMapHint').textContent = `已选 ${cfg.zoneById[S.selected].name}`;

      /* --- 预测曲线 --- */
      const c = this.drawForecast(this.$('spotFcChart'), S, 760);
      this.$('spotFcTitle').textContent = `客流预测 · ${c.z.name}`;
      this.$('spotFcMeta').innerHTML = this.fcMetaHtml(S, c);

      /* --- 分区 chips 高亮 + 列表 --- */
      this.$('spotZoneChips').querySelectorAll('.zchip').forEach(el => {
        el.classList.toggle('on', el.dataset.zid === S.selected);
      });
      const list = this.$('spotZoneList');
      list.innerHTML = S.risk.rows.map(r => {
        const z = cfg.zoneById[r.id];
        const wpct = Math.min(100, r.loadRatio * 100 / 1.6);
        const ppct = Math.min(98, r.ratio * 100 / 1.6);
        return `
        <div class="orow ${S.selected === r.id ? 'sel' : ''}" data-zid="${r.id}">
          <div class="on_">${z.name}<span class="lv" style="color:${r.level.color};border-color:${r.level.color}55;background:${r.level.color}14">${r.level.name}</span></div>
          <div class="obar"><i style="width:${wpct}%;background:${r.level.color}"></i><em style="left:${ppct}%" title="预测峰值 ${AF.util.pct(r.ratio)}"></em></div>
          <div class="onum"><b>${AF.util.int(r.curr)}</b> / ${AF.util.int(z.cap)}</div>
        </div>`;
      }).join('');
      list.querySelectorAll('.orow').forEach(el => {
        el.onclick = () => { S.selected = el.dataset.zid; this.renderAll(S); };
      });
    },

    /* ---------------- 天气与客流 ---------------- */
    renderQuery(S) {
      const cfg = AF.CFG;
      const w = S.sim.history.length ? S.sim.history[S.sim.history.length - 1].weather : AF.interpWeather(S.sim.minute);
      const d = AF.Advisor.wxDesc(w);
      this.$('qWxTime').textContent = `更新于 ${AF.util.hhmm(S.sim.minute)}`;
      this.$('qWxIcon').innerHTML = AF.I(d.icon, 52);
      this.$('qWxTemp').textContent = w.temp.toFixed(0) + '°';
      this.$('qWxCond').textContent = d.cond;
      this.$('qWxRain').textContent = w.rain.toFixed(1) + ' mm/h';
      this.$('qWxRain').className = 'v' + (w.rain >= 2 ? ' bad' : ' good');
      this.$('qWxWind2').textContent = w.wind.toFixed(0) + ' 级';
      this.$('qWxVis').textContent = Math.round(w.vis) + ' km';
      this.$('qWxVis').className = 'v' + (w.vis < 5 ? ' bad' : ' good');
      this.$('qWxFeel').textContent = d.feel;
      this.wxHourStrip(this.$('qWxHours'), S, true);

      /* 第三列：当前景点高德实时天气 */
      const svc = AF.AMapSvc;
      const swx = svc.getSpotWeather(cfg.adcode);
      this.$('qSpotName').textContent = `${cfg.name}（${cfg.district}）`;
      this.$('qSpotLngLat').textContent = `${cfg.lng.toFixed(5)}, ${cfg.lat.toFixed(5)}`;
      if (swx) {
        this.$('qSpotCond').textContent = swx.weather;
        this.$('qSpotTempHum').textContent = `${swx.temperature}°C / ${swx.humidity}%`;
        this.$('qSpotWind').textContent = `${swx.windDirection}风 ${swx.windPower}`;
        this.$('qSpotReport').textContent = swx.reportTime;
      } else {
        this.$('qSpotCond').textContent = d.cond + '（仿真）';
        this.$('qSpotTempHum').textContent = `${w.temp.toFixed(0)}°C / ${Math.round(60 + w.rain * 6)}%`;
        this.$('qSpotWind').textContent = `东南风 ≤${Math.max(1, Math.round(w.wind))} 级`;
        this.$('qSpotReport').textContent = svc.hasKey() ? '获取失败，展示仿真' : '未配置 Key，展示仿真';
      }

      /* 全园承载 */
      const total = cfg.zones.reduce((s, z) => s + (S.sim.occ[z.id] || 0), 0);
      const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
      const ratio = total / capSum;
      const lv = AF.Risk.level(ratio);
      this.$('qOcc').textContent = AF.util.int(total);
      this.$('qOccSub').textContent = `舒适容量 ${AF.util.int(capSum)} 人 · 负载 ${AF.util.pct(ratio)}`;
      const tag = this.$('qParkTag');
      tag.textContent = lv.name; tag.style.color = lv.color; tag.style.borderColor = lv.color + '55';
      AF.Chart.ring(this.$('qRing'), Math.min(1, ratio), { color: lv.color, size: 76, text: Math.round(ratio * 100) + '%' });
      const fcTotal = S.fc.ticks.map((_, i) => cfg.zones.reduce((s, z) => s + (S.fc.zones[z.id][i] || 0), 0));
      const peak = Math.max(...fcTotal);
      const pk = fcTotal.indexOf(peak);
      this.$('qOccFc').textContent = `未来 6h 峰值 ${AF.util.int(peak)} 人 @ ${AF.util.hhmm(S.fc.ticks[pk] || S.sim.minute)}`;
      this.$('qIn').textContent = AF.util.int(S.sim.totalIn);
      this.$('qOut').textContent = AF.util.int(S.sim.totalOut);
      this.$('qHot').textContent = S.risk.rows.filter(r => r.ratio > 1.0).length;
      const maxQ = S.dining.length ? Math.max(...S.dining.map(x => x.wait)) : 0;
      this.$('qQueue').textContent = maxQ + '′';

      /* 分区列表 */
      const list = this.$('qZoneList');
      list.innerHTML = S.risk.rows.map(r => {
        const z = cfg.zoneById[r.id];
        const wpct = Math.min(100, r.loadRatio * 100 / 1.6);
        const ppct = Math.min(98, r.ratio * 100 / 1.6);
        return `
        <div class="orow ${S.selected === r.id ? 'sel' : ''}" data-zid="${r.id}">
          <div class="on_">${z.name}<span class="lv" style="color:${r.level.color};border-color:${r.level.color}55;background:${r.level.color}14">${r.level.name}</span></div>
          <div class="obar"><i style="width:${wpct}%;background:${r.level.color}"></i><em style="left:${ppct}%" title="预测峰值 ${AF.util.pct(r.ratio)}"></em></div>
          <div class="onum"><b>${AF.util.int(r.curr)}</b> / ${AF.util.int(z.cap)}</div>
        </div>`;
      }).join('');
      list.querySelectorAll('.orow').forEach(el => {
        el.onclick = () => { S.selected = el.dataset.zid; this.renderAll(S); };
      });
      /* 分区 chips 高亮 */
      ['qZoneChips', 'spotZoneChips'].forEach(hid => {
        const h = this.$(hid);
        if (h) h.querySelectorAll('.zchip').forEach(el => {
          el.classList.toggle('on', el.dataset.zid === S.selected);
        });
      });
      this.renderQueryChart(S);
    },

    renderZoneChips(S) {
      ['qZoneChips', 'spotZoneChips'].forEach(hid => {
        const host = this.$(hid);
        if (!host) return;
        host.innerHTML = AF.CFG.zones.map(z => `<button class="zchip" data-zid="${z.id}">${z.name}</button>`).join('');
        host.querySelectorAll('.zchip').forEach(el => {
          el.onclick = () => { S.selected = el.dataset.zid; this.renderAll(S); };
        });
      });
    },

    /* 预测曲线（各页共用数据，分别渲染） */
    chartCfg(S) {
      const z = AF.CFG.zoneById[S.selected];
      const hist = S.sim.history.slice(-14);
      const hLabels = hist.map(h => AF.util.hhmm(h.minute));
      const hVals = hist.map(h => h.occ[z.id] || 0);
      const fVals = S.fc.zones[z.id] || [];
      const fLabels = S.fc.ticks.map(t => AF.util.hhmm(t));
      const labels = hLabels.concat(fLabels);
      const actual = hVals.concat(fLabels.map(() => NaN));
      const pred = hLabels.map((_, i) => (i === hLabels.length - 1 ? hVals[i] : NaN)).concat(fVals);
      return {
        z, labels, actual, pred, fVals,
        bandLo: hLabels.map(() => NaN).concat(S.fc.ci[z.id].lo),
        bandHi: hLabels.map(() => NaN).concat(S.fc.ci[z.id].hi)
      };
    },

    drawForecast(host, S, w) {
      const c = this.chartCfg(S);
      AF.Chart.line(host, {
        w: w || 620, h: 190,
        labels: c.labels,
        xTicks: c.labels.map((l, i) => (i % 4 === 0 ? l : '')),
        series: [
          { name: '实况', data: c.actual, color: '#B07D10', width: 2.2, dot: true },
          { name: '预测', data: c.pred, color: '#C96F3B', width: 2.2, dash: '5 3' }
        ],
        band: { lo: c.bandLo, hi: c.bandHi, color: '#C96F3B' },
        refs: [{ y: c.z.cap, label: `舒适容量 ${AF.util.int(c.z.cap)}`, color: '#B5432F' }],
        yMax: Math.max(c.z.cap * 1.5, ...c.fVals, ...c.actual.filter(isFinite)) * 1.1
      });
      return c;
    },

    fcMetaHtml(S, c) {
      const peak = Math.max(...c.fVals);
      const pk = c.fVals.indexOf(peak);
      const r = S.risk.rows.find(x => x.id === c.z.id);
      return `
        <span>预测峰值 <b>${AF.util.int(peak)}</b> 人 @ ${AF.util.hhmm(S.fc.ticks[pk] || 0)}</span>
        <span>风险等级 <b style="color:${r.level.color}">${r.level.name}</b></span>
        <span>触顶时间 <b>${r.tte ? r.tte + ' 分钟' : '窗口内不触顶'}</b></span>
        <span>区间覆盖率 <b>${AF.util.pct(S.metrics.summary(S.sim).picp)}</b></span>`;
    },

    renderQueryChart(S) {
      const c = this.drawForecast(this.$('qFcChart'), S, 900);
      this.$('qFcTitle').textContent = `客流预测 · ${c.z.name}`;
      this.$('qFcMeta').innerHTML = this.fcMetaHtml(S, c);
    },

    /* ---------------- 风险提示 ---------------- */
    renderRiskPage(S) {
      this.renderRiskMap(S);
      /* 风险卡片 */
      const host = this.$('riskCards');
      host.innerHTML = S.risk.rows.map(r => {
        const z = AF.CFG.zoneById[r.id];
        const wpct = Math.min(100, r.loadRatio * 100 / 1.6);
        const ppct = Math.min(98, r.ratio * 100 / 1.6);
        return `
        <div class="rcard l-${r.level.key} ${S.selected === r.id ? 'sel' : ''}" data-zid="${r.id}">
          <div class="rn">${z.name}<span class="lv" style="color:${r.level.color};border-color:${r.level.color}55;background:${r.level.color}14">${r.level.name}</span></div>
          <div class="rv">${AF.util.int(r.curr)}<small> / ${AF.util.int(z.cap)}</small></div>
          <div class="rbar"><i style="width:${wpct}%;background:${r.level.color}"></i><em style="left:${ppct}%"></em></div>
          <div class="rm">
            <span>当前 ${AF.util.pct(r.loadRatio)} · 预测峰值 <b style="color:${r.level.color}">${AF.util.pct(r.ratio)}</b>${r.tte ? ` · <b>${r.tte}′后触顶</b>` : ''}</span>
            <span>风险指数 ${r.index.toFixed(2)}</span>
          </div>
        </div>`;
      }).join('');
      host.querySelectorAll('.rcard').forEach(el => {
        el.onclick = () => { S.selected = el.dataset.zid; this.renderAll(S); };
      });
      /* 告警流 */
      const aHost = this.$('riskAlerts');
      const list = S.alerts.slice(0, 10);
      this.$('riskAlertCount').textContent = `${list.length} 条`;
      aHost.innerHTML = list.length ? list.map(a => `
        <div class="alert ${a.cls}">
          <span class="at">${AF.util.hhmm(a.minute)}</span>
          <span class="ab"><b>${this.esc(a.title)}</b><span>${this.esc(a.desc)}</span></span>
        </div>`).join('') : '<p class="empty" style="padding:8px 2px">暂无告警，园区运行正常。</p>';
      /* 处置 */
      this.renderPolicies(S, this.$('riskPol'), this.$('riskLog'));
    },

    renderRiskMap(S) {
      const route = S.touristPlan ? S.touristPlan.stops.map(s => s.zoneId) : null;
      S.riskMap.showHeat = this.$('riskHeat').checked;
      S.riskMap.selected = S.selected;
      S.riskMap.update(S.sim, S.risk, route);
      this.$('riskMapHint').textContent = `已选 ${AF.CFG.zoneById[S.selected].name}`;
    },

    renderPolicies(S, polHost, logHost) {
      if (!polHost) return;
      polHost.innerHTML = '';
      if (!S.agents.active.length) {
        polHost.innerHTML = '<span class="pol none">当前无生效策略 · 系统处于观察态</span>';
      } else {
        S.agents.active.forEach(a => {
          const c = document.createElement('span');
          c.className = 'pol';
          c.textContent = `${a.title} · 至 ${AF.util.hhmm(AF.CFG.openMin + a.until * AF.CFG.tick)}`;
          c.title = a.detail;
          polHost.appendChild(c);
        });
      }
      if (!logHost) return;
      logHost.innerHTML = '';
      if (!S.agents.log.length) {
        logHost.innerHTML = '<p class="empty" style="padding:10px 4px">播放时间轴后，各智能体将在此提出方案、相互仲裁。</p>';
        return;
      }
      S.agents.log.slice(0, 5).forEach(entry => {
        const card = document.createElement('div');
        card.className = 'acard';
        const decHtml = entry.decisions.slice(0, 4).map(d => {
          const vd = d.verdict === 'adopt' ? 'adopt' : (d.verdict === 'veto' ? 'veto' : 'reject');
          return `<li><span class="vd ${vd}">${d.verdict === 'adopt' ? '采纳' : (d.verdict === 'veto' ? '否决' : '驳回')}</span><b>${this.esc(d.title)}</b>
            <span class="rs">${this.esc(d.reason)}</span></li>`;
        }).join('');
        card.innerHTML = `
          <div class="ah"><span class="tm">${AF.util.hhmm(entry.minute)}</span>
            <span class="ag">协同</span>
            <span class="sm">${this.esc(entry.summary)}${entry.repeat > 1 ? ` ×${entry.repeat}` : ''}</span></div>
          <ul>${decHtml}</ul>`;
        logHost.appendChild(card);
      });
    },

    /* ---------------- 出行规划 ---------------- */
    renderPersonas(S) {
      const host = this.$('tripPersonas');
      host.innerHTML = AF.CFG.personas.map(p => `
        <button class="pchip ${p.id === S.personaId ? 'on' : ''}" data-pid="${p.id}">
          <i style="background:${p.color}"></i>${p.name}
          <span style="color:var(--dim);font-size:11px">${AF.util.pct(p.share)}</span>
        </button>`).join('');
      host.querySelectorAll('.pchip').forEach(el => {
        el.onclick = () => {
          S.personaId = el.dataset.pid;
          S.replan = null;
          S.touristPlan = AF.Router.itinerary(S.sim, { personaId: S.personaId });
          this.renderPersonas(S);
          this.renderTrip(S);
          this.renderRiskMap(S);
        };
      });
    },

    renderTrip(S) {
      const plan = S.touristPlan;
      const gateName = AF.CFG.zoneById[AF.CFG.gateIds[0]].name;
      const tl = this.$('tripTimeline');
      if (!plan || !plan.stops.length) {
        tl.innerHTML = '<p class="empty" style="padding:10px 2px">当前时段已无法安排完整行程，建议明日早点入园。</p>';
        this.$('tripSummary').textContent = '—';
      } else {
        this.$('tripSummary').textContent = `${AF.CFG.name} · ${plan.persona} · 约 ${Math.round(plan.total / 60 * 10) / 10} 小时 · 步行 ${plan.walk}′ · 排队 ${plan.wait}′`;
        tl.innerHTML = plan.stops.map((s, i) => `
          <div class="tripstop">
            <div class="tn" style="background:${s.level.color}">${i + 1}</div>
            <div class="tb">
              <div class="tt"><span class="nm">${s.name}</span><span class="ar">${AF.util.hhmm(s.arrive)}</span></div>
              <div class="mt">建议停留 ${s.stay}′ · 排队约 ${s.queue}′ · 负载 ${AF.util.pct(s.load)}</div>
              <div class="tp">${s.tip}</div>
            </div></div>`).join('') + `
          <div class="tripstop">
            <div class="tn" style="background:#8B7558">终</div>
            <div class="tb">
              <div class="tt"><span class="nm">返回${gateName}</span><span class="ar">${AF.util.hhmm(plan.endAt)}</span></div>
              <div class="mt">返程步行约 ${plan.ret}′</div>
            </div></div>`;
      }

      /* 餐饮 */
      this.$('tripDining').innerHTML = S.dining.map(d => `
        <div class="drow">
          <span class="dn">${d.name}<span class="dbadge">${d.indoor ? '室内' : '露天'}</span></span><span class="dw">${d.wait}<small>分钟</small></span>
          <span class="dz">${d.zoneName} · ${d.style} · 排队 ${d.queue} 人 · 人均 ¥${d.price}</span>
          <div class="dbar"><i class="${d.wait > 35 ? 'hot' : ''}" style="width:${Math.min(100, d.wait / 60 * 100)}%"></i></div>
        </div>`).join('') || '<p class="empty" style="padding:8px 2px">该景点暂无餐饮点位数据。</p>';

      /* 决策依据 */
      const hot = S.risk.rows.filter(r => r.ratio > 0.9);
      const pname = plan ? plan.persona : '游客';
      this.$('tripWhy').innerHTML = `
        <div class="why"><span class="wn">1</span><div><b>时机优先</b>：当前 ${AF.util.hhmm(S.sim.minute)}，${hot.length ? `${hot.slice(0, 2).map(h => h.name).join('、')} 已超阈值，行程把高峰点位后移` : `${AF.CFG.name}负载健康，按偏好直接安排`}。</div></div>
        <div class="why"><span class="wn">2</span><div><b>路径最优</b>：边权综合步行时间、排队、拥挤度与天气暴露四项，降雨时户外段权重上浮，优先走室内连通段。</div></div>
        <div class="why"><span class="wn">3</span><div><b>画像匹配</b>：按「${pname}」的偏好分配点位${pname === '亲子家庭' ? '，优先亲子与餐饮点位' : pname === '银发游客' ? '，优先室内展馆与文化点位' : pname === '团队游客' ? '，优先地标与固定动线' : '，优先地标景观与摄影点位'}。</div></div>
        <div class="why"><span class="wn">4</span><div><b>动态可回退</b>：天气或客流突变时，行程每 15 分钟自动重算，已完成的点位不重复计入。</div></div>`;

      /* 重排结果 */
      const rp = this.$('tripReplanPanel');
      if (!S.replan) { rp.style.display = 'none'; return; }
      rp.style.display = '';
      const r = S.replan;
      this.$('replanTag').textContent = r.savedWait > 0 ? `省 ${Math.round(r.savedWait)}′` : '已最优';
      this.$('replanTag').style.color = r.savedWait > 0 ? 'var(--green)' : '';
      this.$('replanBox').innerHTML = `
        <div class="replanstat">
          <div class="rs-box"><span>原计划排队</span><b>${Math.round(r.before)}′</b></div>
          <div class="rs-box"><span>重排后排队</span><b class="good">${Math.round(r.after)}′</b></div>
        </div>
        <div class="reason">${this.esc(r.reason)}</div>
        <div class="newroute"><h4>新动线</h4>
        ${r.newPlan.stops.map((s, i) => `<div class="nr-row"><span class="no">${i + 1}</span><span>${s.name}</span><span class="nt">${AF.util.hhmm(s.arrive)}</span></div>`).join('')}
        </div>`;
    },

    /* ---------------- AI 顾问 ---------------- */
    renderAskCards(S) {
      const cfg = AF.CFG;
      const hotZone = cfg.zones.filter(z => z.kind === 'spot').sort((a, b) => (b.pop || 0) - (a.pop || 0))[0];
      const hz = hotZone ? hotZone.name : '核心区';
      const qs = [
        { q: `${cfg.name}介绍一下，有什么好玩的？`, d: '景点介绍与游玩项目清单' },
        { q: `今天天气怎么样，需要带伞吗？`, d: '高德实时天气 + 未来数小时降雨提醒' },
        { q: `${hz}现在人多吗？`, d: '指定分区的实时负载与预测峰值' },
        { q: '现在有哪些风险要注意？', d: '拥堵分区清单与系统处置进展' },
        { q: '哪里吃饭不用排队？', d: '餐饮排队对比与推荐' },
        { q: '帮我安排 2 小时行程', d: '按画像生成避堵动线' }
      ];
      this.$('askCards').innerHTML = qs.map(x => `
        <button class="askcard" data-q="${this.esc(x.q)}">
          <div class="q">${x.q}</div><div class="d">${x.d}</div>
        </button>`).join('');
      this.$('askCards').querySelectorAll('.askcard').forEach(el => {
        el.onclick = () => window.__askAdvisor(el.dataset.q);
      });
      this.$('chatChips').innerHTML = qs.slice(0, 4).map(x =>
        `<button class="qchip" data-q="${this.esc(x.q)}">${x.q}</button>`).join('');
      this.$('chatChips').querySelectorAll('.qchip').forEach(el => {
        el.onclick = () => window.__askAdvisor(el.dataset.q);
      });
      /* 顾问头像随景点印章 */
      document.querySelectorAll('.msg.bot .avatar').forEach(el => { el.textContent = cfg.seal; });
      this._botSeal = cfg.seal;
    },

    /* ---------------- 顾问页整体随景点刷新 ----------------
     * 切换景点 / 进入顾问页时调用：推荐问题、快捷 chips、顾问印章、
     * 页头副标题与输入框提示全部按新景点口径重建，避免残留旧景点内容。 */
    renderAdvisor(S) {
      const cfg = AF.CFG;
      const sub = this.$('advisorSub');
      if (sub) sub.textContent = `基于${cfg.name}的实时客流、天气、风险与餐饮数据问答，直接问，立刻答。`;
      const inp = this.$('chatInput');
      if (inp) inp.placeholder = `问问${cfg.name}的天气、客流、风险，或让我帮你规划行程…`;
      /* 推荐问题/顾问印章只在景点变化时重建，避免 tick 期间反复重绘打断交互 */
      if (this._advSpot !== S.spotId) { this._advSpot = S.spotId; this.renderAskCards(S); }
    },

    chatAppend(role, html) {
      const log = this.$('chatLog');
      const div = document.createElement('div');
      if (role === 'sys') {
        div.className = 'msg sys';
        div.innerHTML = `<div class="sysline">${html}</div>`;
      } else {
        div.className = 'msg ' + role;
        div.innerHTML = `<div class="avatar">${role === 'user' ? '我' : (this._botSeal || AF.CFG.seal)}</div><div class="bubble">${html}</div>`;
      }
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
      return div;
    },

    /* ---------------- 运营大屏 ---------------- */
    renderOps(S) {
      const cfg = AF.CFG;
      /* 全园承载 */
      const total = cfg.zones.reduce((s, z) => s + (S.sim.occ[z.id] || 0), 0);
      const capSum = cfg.zones.reduce((s, z) => s + z.cap, 0);
      const ratio = total / capSum;
      const lv = AF.Risk.level(ratio);
      this.$('parkOcc').textContent = AF.util.int(total);
      this.$('parkSub').textContent = `舒适容量 ${AF.util.int(capSum)} 人 · 负载 ${AF.util.pct(ratio)}`;
      const tag = this.$('parkTag');
      tag.textContent = lv.name; tag.style.color = lv.color; tag.style.borderColor = lv.color + '55';
      AF.Chart.ring(this.$('parkRing'), Math.min(1, ratio), { color: lv.color, size: 76, text: Math.round(ratio * 100) + '%' });
      const fcTotal = S.fc.ticks.map((_, i) => cfg.zones.reduce((s, z) => s + (S.fc.zones[z.id][i] || 0), 0));
      const peak = Math.max(...fcTotal);
      const pk = fcTotal.indexOf(peak);
      this.$('parkForecast').textContent = `未来 6h 峰值 ${AF.util.int(peak)} 人 @ ${AF.util.hhmm(S.fc.ticks[pk] || S.sim.minute)}`;
      this.$('kIn').textContent = AF.util.int(S.sim.totalIn);
      this.$('kOut').textContent = AF.util.int(S.sim.totalOut);
      this.$('kHot').textContent = S.risk.rows.filter(r => r.ratio > 1.0).length;
      const maxQ = S.dining.length ? Math.max(...S.dining.map(x => x.wait)) : 0;
      this.$('kQueue').textContent = maxQ + '′';

      /* 分区风险（紧凑列表） */
      const host = this.$('risklist');
      host.innerHTML = '';
      S.risk.rows.forEach(r => {
        const z = cfg.zoneById[r.id];
        const row = document.createElement('div');
        row.className = 'rrow' + (S.selected === r.id ? ' sel' : '');
        const wpct = Math.min(100, r.loadRatio * 100 / 1.6);
        const ppct = Math.min(98, r.ratio * 100 / 1.6);
        row.innerHTML = `
          <div class="nm">${z.name}<span class="lv" style="color:${r.level.color};border-color:${r.level.color}55;background:${r.level.color}14">${r.level.name}</span></div>
          <div class="num">${AF.util.int(r.curr)} / ${AF.util.int(z.cap)}</div>
          <div class="bar"><i style="width:${wpct}%;background:${r.level.color}"></i><em style="left:${ppct}%" title="预测峰值"></em></div>
          <div class="meta"><span>当前 ${AF.util.pct(r.loadRatio)} · 峰值 <b style="color:${r.level.color}">${AF.util.pct(r.ratio)}</b>${r.tte ? ` · ${r.tte}′后触顶` : ''}</span><span>指数 ${r.index.toFixed(2)}</span></div>`;
        row.onclick = () => { S.selected = r.id; this.renderAll(S); };
        host.appendChild(row);
      });

      /* 地图 + 预测 */
      const route = S.touristPlan ? S.touristPlan.stops.map(s => s.zoneId) : null;
      S.map.showHeat = this.$('heatToggle').checked;
      S.map.selected = S.selected;
      S.map.update(S.sim, S.risk, route);
      this.$('mapHint').textContent = `已选 ${cfg.zoneById[S.selected].name}`;
      const c = this.drawForecast(this.$('fcChart'), S, 620);
      this.$('fcTitle').textContent = `客流预测 · ${c.z.name}`;
      this.$('fcMeta').innerHTML = this.fcMetaHtml(S, c);

      /* 决策台 + 告警 */
      this.renderPolicies(S, this.$('activepol'), this.$('agentlog'));
      const aHost = this.$('alerts');
      const list = S.alerts.slice(0, 8);
      this.$('alertCount').textContent = `${list.length} 条`;
      aHost.innerHTML = list.length ? list.map(a => `
        <div class="alert ${a.cls}">
          <span class="at">${AF.util.hhmm(a.minute)}</span>
          <span class="ab"><b>${this.esc(a.title)}</b><span>${this.esc(a.desc)}</span></span>
        </div>`).join('') : '<p class="empty" style="padding:8px 4px">暂无告警。</p>';
    },

    /* ---------------- 效果评价 ---------------- */
    renderEval(S) {
      const m = S.metrics.summary(S.sim);
      const grid = this.$('evalgrid');
      const cards = [
        { k: '预测平均绝对误差 MAPE', v: (m.mape * 100).toFixed(1), u: '%', d: '分区级 15 分钟粒度，按 15min~6h 各提前量滚动对账（误差主要来自未知大巴脉冲）', t: m.mape < 0.12 ? '达标（<12%）' : '偏高，需调天气修正系数' },
        { k: '预测区间覆盖率 PICP', v: (m.picp * 100).toFixed(0), u: '%', d: '真实值落在预测带内的比例，目标 80%±10', t: m.picp > 0.7 && m.picp < 0.95 ? '区间标定合理' : '区间偏窄或偏宽' },
        { k: '峰值时刻误差', v: m.peakErr === null ? '—' : AF.util.sgn(m.peakErr), u: 'min', d: '全园峰值出现时刻 vs 1 小时前预测', t: m.peakErr !== null && Math.abs(m.peakErr) <= 30 ? '命中（±30min）' : '待积累样本' },
        { k: '拥堵时长', v: m.congTicks * 15, u: 'min', d: `存在超载分区的累计时长（当前 ${m.congTicks} 个时间片）`, t: '越低越好，基准为未干预' },
        { k: '负载基尼系数', v: m.gini.toFixed(2), u: '', d: '各分区负载均衡度，0 为完全均衡', t: m.gini < 0.35 ? '分布较均衡' : '仍存在冷热不均' },
        { k: '人均在途时间', v: m.perCapitaTransit.toFixed(0), u: 'min', d: '累计人·分钟 ÷ 入园人数，衡量动线效率', t: '含排队与步行' },
        { k: '决策响应时延', v: m.avgLatency === null ? '—' : Math.round(m.avgLatency), u: 'min', d: '策略生效到目标分区负载止涨的时长（连续 2 个时间片不再上升）', t: '目标 < 45min' },
        { k: '累计吞吐', v: AF.util.int(m.throughput), u: '人', d: '已出园人数，与入园对比校验人流守恒', t: '出园率正常' }
      ];
      grid.innerHTML = cards.map(c => `
        <div class="evalcard"><div class="ek">${c.k}</div>
          <div class="ev">${c.v}<small>${c.u}</small></div>
          <div class="ed">${c.d}</div><div class="et">${c.t}</div></div>`).join('');

      const rows = [
        ['预测类', 'MAPE', 'Σ|预测−实况| / Σ实况', '< 12%', '反映模型整体偏差，分区加权'],
        ['预测类', 'PICP', '落在 [P10,P90] 的比例', '80% ± 10', '区间太窄会漏报，太宽则失去预警价值'],
        ['预测类', '峰值命中率', '|预测峰值时刻−实际| ≤ 30min', '> 80%', '决定限流与增派人力是否踩点'],
        ['决策类', '拥堵时长', 'Σ(分区负载>100% 的时间片)', '环比 −30%', '核心业务指标'],
        ['决策类', '平均排队', 'Σ排队人数/服务率 ÷ 点位数', '< 25 min', '游客体验的主观测来源'],
        ['决策类', '负载基尼', 'Gini(各分区负载)', '< 0.35', '衡量体验不均衡'],
        ['决策类', '人均在途', '人·分钟 / 入园人数', '< 90 min', '动线效率'],
        ['工程类', '响应时延', '策略生效→目标负载止涨', '< 45 min', '多智能体闭环速度'],
        ['工程类', '提案采纳率', '采纳数 / 提案数', '30%~60%', '过低说明规则保守，过高说明缺少否决'],
        ['工程类', '数据可用率', '有效源数 / 总源数', '> 99%', '降级时自动切换回填策略']
      ];
      this.$('evaltable').innerHTML = `<table><thead><tr>
        <th>类别</th><th>指标</th><th>口径 / 公式</th><th>目标</th><th>说明</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td>${r[2]}</td><td><span class="ok">${r[3]}</span></td><td>${r[4]}</td></tr>`).join('')}
        </tbody></table>
        <p class="empty" style="margin-top:12px">当前景点：${AF.CFG.name}。样本量：${m.samples} 个分区·时间片对账点。MAPE 与 PICP 随播放自动累积，重置后重新计算。</p>`;
    },

    /* ---------------- 系统设计 ---------------- */
    renderDesign() {
      this.$('design').innerHTML = AF.DOCS || '';
    },

    /* ---------------- 当前位置与实时天气（高德接入层） ---------------- */
    renderAmap(S) {
      const svc = AF.AMapSvc;
      const st = svc._cache;
      const tag = this.$('amapStatus');
      if (!st) { tag.className = 'tag'; tag.textContent = '获取中…'; return; }
      const wx = st.weather, loc = st.location;
      if (st.status === 'live' || st.status === 'partial') {
        tag.className = 'tag ' + (st.status === 'live' ? 'live' : 'warn');
        tag.textContent = st.status === 'live' ? (loc.source === 'manual' ? '高德实时数据 · 手动坐标' : '高德实时数据') : '定位成功 · 天气降级';
      } else {
        tag.className = 'tag warn';
        tag.textContent = navigator.onLine === false ? '离线 · 仿真数据' : (svc.hasKey() ? '降级 · 仿真数据' : '未配置 Key · 仿真数据');
      }
      this.$('locAddr').textContent = loc ? loc.address : '未获取到定位';
      this.$('locLngLat').textContent = loc ? `${loc.lng.toFixed(6)}, ${loc.lat.toFixed(6)}` : '—';
      this.$('locCity').textContent = loc ? `${loc.city || '—'} / ${loc.adcode || '—'}` : '—';
      this.$('locTime').textContent = loc ? loc.locateTime : '—';
      this.$('wxCond').textContent = wx ? wx.weather : '—';
      this.$('wxTempHum').textContent = wx ? `${wx.temperature}°C / ${wx.humidity}%` : '—';
      this.$('wxWind').textContent = wx ? `${wx.windDirection}风 ${wx.windPower}` : '—';
      this.$('wxReport').textContent = wx ? wx.reportTime : '—';
      this.$('amapNote').textContent = st.note || '';
    },

    /* ---------------- 全量刷新 ---------------- */
    /* 当前可见页对应的渲染函数：renderAll 只刷顶栏+可见页。
     * 隐藏页在 route() 进入时渲染；切景点后的隐藏页全量刷新由 main.js 延迟调度。
     * 这是切换/播放性能的关键：避免每个 tick、每次切换都重绘九个页的 DOM。 */
    pagesFor(S) {
      switch (S.page) {
        case 'home': return ['renderPortal'];
        case 'spot': return ['renderSpot'];
        case 'query': return ['renderQuery', 'renderAmap'];
        case 'risk': return ['renderRiskPage'];
        case 'trip': return ['renderTrip'];
        case 'ops': return ['renderOps'];
        case 'eval': return ['renderEval'];
        case 'advisor': return ['renderAdvisor'];   // 顾问身份/推荐问题随景点变化，需随切换与 tick 保持口径
        default: return [];              // design 无随 tick 变化的数据
      }
    },

    renderAll(S) {
      this.renderTopbar(S);
      this.pagesFor(S).forEach(k => this[k](S));
    },

    /* 全量渲染（切换景点后的延迟补刷、显式重建场景） */
    renderAllPages(S) {
      this.renderTopbar(S);
      ['renderPortal', 'renderSpot', 'renderQuery', 'renderAmap',
        'renderRiskPage', 'renderTrip', 'renderOps', 'renderEval', 'renderAdvisor'].forEach(k => this[k](S));
    }
  };
})();
