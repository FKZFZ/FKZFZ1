/* ============================================================
 * main.js — 状态编排、hash 路由、景点切换、时间轴、事件注入、AI 顾问接线
 * ------------------------------------------------------------
 * 多景点版：AF.CFG 由当前景点动态构建；switchSpot() 负责
 * 重建仿真/智能体/指标、切换主题、地图飞行、按 adcode 拉取景点天气。
 * ============================================================ */
(function () {
  const S = {
    sim: new AF.Sim(),
    agents: new AF.Agents(),
    metrics: new AF.Metrics(),
    spotId: AF.CFG.spotId,
    selected: AF.CFG.defaultZone,
    personaId: 'family',
    playing: false,
    speed: 3,
    alerts: [],
    alertKeys: {},
    touristPlan: null,
    replan: null,
    degraded: null,
    fc: null, risk: null, dining: null,
    page: 'home',
    spotGen: 0,          // 景点代际：异步回调跨切换校验
    eventTimers: []      // 事件恢复定时器句柄，切景点时统一作废
  };
  window.__S = S;

  /* 各景点配置快照，重置时还原被事件改写的天气/道路 */
  const ORIG = {};
  AF.SPOTS.forEach(sp => {
    ORIG[sp.id] = JSON.parse(JSON.stringify({ weather: sp.sim.weather, roads: sp.sim.roads }));
  });

  let timer = null;

  /* ---------------- 核心刷新 ---------------- */
  function refresh(opts = {}) {
    S.fc = S.sim.forecast(24, 3);
    S.dining = AF.Dining.snapshot(S.sim);
    S.risk = AF.Risk.scan(S.sim, S.fc);
    S.metrics.store(S.sim, S.fc);

    const needCycle = opts.force || S.sim.tick % 2 === 0;
    if (needCycle) {
      S.agents.cycle(S.sim, S.fc, S.risk, S.dining);
      const newest = S.agents.log[0];
      if (newest && newest.adopted.length) {
        S.metrics.registerAdoption(S.sim, newest.adopted);
        newest.adopted.forEach(a => pushAlert(a.kind === 'weatherAlert' ? 'orange' : 'yellow',
          a.title, a.detail.slice(0, 62) + '…'));
      }
    }

    buildAlerts();
    if (!opts.keepPlan) S.touristPlan = AF.Router.itinerary(S.sim, { personaId: S.personaId });
    AF.UI.renderAll(S);
  }

  /* ---------------- 告警生成（去重 + 限流） ---------------- */
  function pushAlert(cls, title, desc) {
    const key = title + '|' + Math.floor(S.sim.tick / 6);
    if (S.alertKeys[key]) return;
    S.alertKeys[key] = 1;
    S.alerts.unshift({ cls, minute: S.sim.minute, title, desc });
    if (S.alerts.length > 20) S.alerts.pop();
  }

  function buildAlerts() {
    S.risk.rows.filter(r => r.level.key === 'red' || r.level.key === 'orange').slice(0, 3).forEach(r => {
      const z = AF.CFG.zoneById[r.id];
      pushAlert(r.level.key, `${r.name} ${r.level.name}（${AF.util.pct(r.loadRatio)}）`,
        `${AF.util.int(r.curr)} / 舒适 ${AF.util.int(z.cap)}${r.tte ? ` · ${r.tte} 分钟后触顶` : ' · 已超阈值'} · 风险指数 ${r.index.toFixed(2)}`);
    });
    const h = S.sim.history[S.sim.history.length - 1];
    if (h && h.sev > 0.5) {
      pushAlert('orange', `强降雨 ${h.weather.rain.toFixed(1)} mm/h`, `能见度 ${Math.round(h.weather.vis)} km，户外项目限流，通行能力下降 ${Math.round(h.sev * 35)}%`);
    }
    const worstDining = S.dining[0];
    if (worstDining && worstDining.wait > 45) {
      pushAlert('yellow', `${worstDining.name} 排队 ${worstDining.wait} 分钟`, `排队 ${worstDining.queue} 人，已推送错峰与替代点`);
    }
  }

  /* ---------------- 时间轴 ---------------- */
  function stepOnce() {
    if (S.sim.minute >= AF.CFG.closeMin) { pause(); return; }
    S.sim.step();
    S.metrics.observe(S.sim);
    refresh();
  }
  function play() {
    if (S.sim.minute >= AF.CFG.closeMin) return;
    S.playing = true;
    tick();
    timer = setInterval(tick, 1400 / S.speed);
    syncPlayBtns();
  }
  function tick() {
    if (S.sim.minute >= AF.CFG.closeMin) { pause(); return; }
    stepOnce();
  }
  function pause() {
    S.playing = false;
    clearInterval(timer); timer = null;
    syncPlayBtns();
  }
  function syncPlayBtns() {
    const icon = AF.I(S.playing ? 'pause' : 'play', 11), txt = S.playing ? '暂停' : '播放';
    AF.UI.$('playIcon').innerHTML = icon;
    AF.UI.$('playText').textContent = txt;
    AF.UI.$('tbPlayIcon').innerHTML = icon;
    AF.UI.$('tbPlayTxt').textContent = S.playing ? '暂停' : '演示';
  }

  /* ---------------- 场景注入（按当前景点 events 配置生成） ---------------- */
  function runEvent(evCfg) {
    const cfg = AF.CFG;
    if (!evCfg) return;
    switch (evCfg.ev) {
      case 'storm': {
        const h0 = Math.floor(S.sim.minute / 60);
        const lastH = cfg.weather[cfg.weather.length - 1].h;
        for (let h = h0; h <= Math.min(lastH, h0 + 2); h++) {
          const w = cfg.weather.find(x => x.h === h);
          if (w) { w.rain = Math.max(w.rain, 7.5); w.wind = Math.max(w.wind, 7); w.vis = Math.min(w.vis, 3); }
        }
        pushAlert('orange', '气象台突发预警：短时强降雨', `${AF.util.hhmm(S.sim.minute)} 起 2 小时内雨强 7.5mm/h，系统已提前重算客流与运力`);
        break;
      }
      case 'surge': {
        S.sim.surge = { until: S.sim.tick + 4 };
        pushAlert('yellow', '团队大巴集中抵达', `+${AF.util.int(cfg.dailyCap * 0.04)} 人/小时 持续 1 小时，主入口闸机预计排队 12 分钟`);
        break;
      }
      case 'show': {
        const zid = evCfg.zone || cfg.defaultZone;
        S.sim.occ[zid] = (S.sim.occ[zid] || 0) + (evCfg.amt || 500);
        pushAlert('yellow', evCfg.title || '活动散场', evCfg.desc || `${AF.util.int(evCfg.amt || 500)} 人短时涌入 ${cfg.zoneById[zid].name}，已触发分流`);
        break;
      }
      case 'road': {
        const mainRoad = (cfg.gates[0] || {}).road || 'main';
        const h0 = Math.floor(S.sim.minute / 60);
        const lastH = cfg.weather[cfg.weather.length - 1].h;
        for (let h = h0; h <= Math.min(lastH, h0 + 2); h++) {
          if (cfg.roads[mainRoad] && cfg.roads[mainRoad][h] !== undefined) cfg.roads[mainRoad][h] = 0.98;
        }
        pushAlert('orange', '进场道路事故', `进场道路饱和度 98%，到达量折减约 45%，停车引导至备用场`);
        break;
      }
      case 'ride': {
        /* 设施停运：关闭与该分区相连的一条高热边一段时间。
         * 定时器带景点代际：切换景点后自动作废，不会把旧景点的分区/边状态写回新景点。 */
        const gen = S.spotGen;
        const zid = evCfg.zone;
        const edge = cfg.edges.find(e => (e.a === zid || e.b === zid) && !e.defaultClosed && e.cap >= 30);
        const later = (fn, ms) => S.eventTimers.push(setTimeout(() => {
          if (gen !== S.spotGen) return;                 // 已切走：丢弃
          fn(); refresh({ keepPlan: true });
        }, ms));
        if (edge) {
          S.sim.extraClosed[edge.id] = true;
          later(() => { S.sim.extraClosed[edge.id] = false; }, 9000);
        }
        S.sim.zoneClosed[zid] = true;
        later(() => { S.sim.zoneClosed[zid] = false; }, 9000);
        pushAlert('red', evCfg.title || '设施临时停运', evCfg.desc || '相关分区启动只出不进，已自动改派路线');
        break;
      }
    }
  }

  /* 事件注入按钮的统一入口：执行事件 + 刷新 */
  function injectEvent(evCfg, chipEl) {
    runEvent(evCfg);
    if (chipEl) chipEl.classList.add('on');
    refresh({ force: true, keepPlan: true });
  }

  /* ---------------- 重置 ----------------
   * opts.quiet：只重建状态不渲染（切换流程内部用，避免重复全量 renderAll） */
  function reset(opts = {}) {
    pause();
    const o = ORIG[S.spotId];
    AF.CFG.weather = JSON.parse(JSON.stringify(o.weather));
    AF.CFG.roads = JSON.parse(JSON.stringify(o.roads));
    AF._reachCache = null;
    S.sim = new AF.Sim();
    S.agents = new AF.Agents();
    S.metrics = new AF.Metrics();
    S.alerts = []; S.alertKeys = {}; S.replan = null; S.degraded = null;
    document.querySelectorAll('#evChips .chip').forEach(c => c.classList.remove('on'));
    for (let i = 0; i < 8; i++) { S.sim.step(); S.metrics.observe(S.sim); }
    /* quiet：只推进状态不计算不渲染（切换流程随后统一 refresh 一次，省一轮 forecast+cycle） */
    if (!opts.quiet) refresh({ force: true });
  }

  /* ---------------- 景点切换 ----------------
   * 性能与正确性设计：
   *  - 代际计数 S.spotGen：所有跨切换的异步回调（天气、事件恢复定时器）带代际校验，
   *    旧景点的迟到回调一律丢弃，不污染新景点状态；
   *  - 连续点击合并：用户快速连点时，同一帧内的多次请求只执行最后一次（rAF 合并），
   *    避免 N 次全量重建排队卡死主线程；opts.sync=true（程序化调用，如 AI 顾问）
   *    则立即同步执行，保证调用方随后读到新状态；
   *  - 单次切换只做一遍：reset(quiet) 只算不画 → 重建 chrome/chips/地图 → 渲染一次；
   *  - 隐藏页延迟补刷：切换后先保证可见页即时可用，其余页在空闲帧分批补刷，
   *    不在切换的关键路径上重绘九个页。 */
  let switchPending = null;      // { spotId, opts } 待合并的切换请求
  let switchRaf = 0;
  let backfillTimer = 0;

  function doSwitch(spotId, opts = {}) {
    const spot = AF.spotById(spotId);
    if (!spot) return;
    pause();

    /* 0) 作废上一景点遗留的异步定时器（设施停运恢复等），防止写回新状态 */
    S.spotGen = (S.spotGen || 0) + 1;
    const gen = S.spotGen;
    S.eventTimers.forEach(clearTimeout);
    S.eventTimers.length = 0;
    clearTimeout(backfillTimer);

    /* 1) 重建配置（CFG 是全局单例引用，各模块均实时读取） */
    AF.CFG = AF.buildCfg(spotId);
    AF._reachCache = null;
    S.spotId = spotId;
    S.selected = AF.CFG.defaultZone;
    S.touristPlan = null; S.replan = null;
    S.alerts = []; S.alertKeys = {}; S.degraded = null;

    /* 2) 持久化选择 + URL 同步（不触发路由重入）
     *    注意：file:// 下为 opaque origin，部分浏览器（Chrome/Firefox）对
     *    history.replaceState 抛 SecurityError。此处必须捕获并降级，
     *    否则切换流程中途夭折：S.spotId/CFG 已更新而主题、仿真、渲染未执行，
     *    界面停留在"半更新"状态（顶栏旧景点 + 列表新景点 + NaN 数据）。 */
    try { localStorage.setItem('af.spot', spotId); } catch (e) { /* 忽略 */ }
    if (opts.syncHash !== false && location.hash.indexOf('spotId=') < 0) {
      const page = (location.hash || '#/home').split('?')[0].replace(/^#\/?/, '') || 'home';
      try {
        history.replaceState(null, '', `#/${page}?spotId=${spotId}`);
      } catch (e) {
        /* 降级：直接改 hash。会触发 hashchange，但 route() 对同景点有重入保护，不会死循环 */
        try { location.hash = `#/${page}?spotId=${spotId}`; } catch (e2) { /* 忽略 */ }
      }
    }

    /* 3) 主题（body data-theme + data-spot 驱动 CSS 变量与 hero 装饰） */
    document.body.dataset.theme = spot.theme;
    document.body.dataset.spot = spot.id;
    /* hero 入场微动画：重启 CSS 动画需先移除类、强制回流再加回 */
    document.body.classList.remove('spot-anim');
    void document.body.offsetWidth;
    document.body.classList.add('spot-anim');

    /* 4-5) 引擎 + UI 重建。任一子步骤抛错只记录、不中断：
     *      保证随后的渲染一定执行，状态与界面在同一次切换内收敛，不留半成品 */
    try {
      reset({ quiet: true });
      AF.UI.applySpotChrome(S);
      AF.UI.renderEventChips(S, injectEvent);
      AF.UI.renderZoneChips(S);
      AF.UI.rebuildMaps(S);
    } catch (e) {
      console.error('[switch] 重建子步骤异常（继续渲染）', e);
    }
    /* 4.5) 顾问会话随景点重置：清空旧景点问答，避免旧内容与新顶栏并存造成口径混乱；
     *      随后由 renderAdvisor（refresh/backfill/route 三条路径都会触达）重建推荐问题与顾问身份 */
    try {
      const log = AF.UI.$('chatLog');
      if (log) log.innerHTML = '';
      chatHistory.length = 0;
      advisorGreeted = false;
      AF.UI.chatAppend('sys', `已切换到 <b>${spot.name}</b>（${spot.district} · ${spot.themeName}主题），以下问答均按该景点实时数据作答。`);
    } catch (e) { console.error('[switch] 顾问会话重置异常', e); }

    /* 渲染一次：顶栏 + 当前可见页（隐藏页稍后补刷） */
    try { refresh({ force: true }); } catch (e) { console.error('[switch] 渲染异常', e); }

    /* 6) 高德地图：飞行到当前景点 + 高亮 marker；并按 adcode 拉取景点实时天气 */
    if (AF.WuhanMap) AF.WuhanMap.focusSpot(spotId);
    if (AF.AMapSvc.spotWeather) {
      AF.AMapSvc.spotWeather(spot.adcode).then(wx => {
        if (gen !== S.spotGen || !wx) return;             // 已切走 / 无新数据：丢弃
        if (S.page === 'spot' || S.page === 'query') AF.UI.renderAll(S);
      }).catch(e => console.warn('[amap:spotwx]', e.message));
    }

    /* 7) 隐藏页延迟补刷：让切换先上屏，再在空闲帧补齐其余页的数据视图 */
    backfillTimer = setTimeout(() => {
      if (gen !== S.spotGen) return;
      AF.UI.renderAllPages(S);
    }, 120);

    window.scrollTo({ top: 0 });
  }

  function switchSpot(spotId, opts = {}) {
    const spot = AF.spotById(spotId);
    if (!spot || spotId === S.spotId) return;
    /* 程序化同步调用（AI 顾问等）：立即执行，保证后续同步读状态正确 */
    if (opts.sync) {
      if (switchRaf) { cancelAnimationFrame(switchRaf); switchRaf = 0; switchPending = null; }
      doSwitch(spotId, opts);
      return;
    }
    /* 用户连点合并：同一帧内只保留最后一次目标 */
    switchPending = { spotId, opts };
    if (switchRaf) return;
    switchRaf = requestAnimationFrame(() => {
      switchRaf = 0;
      const p = switchPending; switchPending = null;
      if (p && p.spotId !== S.spotId) doSwitch(p.spotId, p.opts);
    });
  }
  window.__switchSpot = switchSpot;

  function refreshChipState() {
    document.querySelectorAll('#evChips .chip').forEach(c => c.classList.remove('on'));
  }
  /* ---------------- hash 路由 ---------------- */
  const PAGES = ['home', 'spot', 'query', 'risk', 'trip', 'advisor', 'ops', 'eval', 'design', 'me'];
  function route() {
    let h = (location.hash || '#/home').replace(/^#\/?/, '');
    /* 支持 #/home?spotId=xxx 形式：先解析景点参数再取页名 */
    const qs = h.indexOf('?');
    if (qs >= 0) {
      const params = new URLSearchParams(h.slice(qs + 1));
      const sid = params.get('spotId');
      h = h.slice(0, qs);
      if (sid && sid !== S.spotId && AF.spotById(sid)) { switchSpot(sid, { syncHash: false }); }
    }
    if (!PAGES.includes(h)) h = 'home';
    S.page = h;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const el = AF.UI.$('page-' + h);
    if (el) el.classList.add('active');
    document.querySelectorAll('#mainNav a').forEach(a => a.classList.toggle('active', a.dataset.page === h));
    /* 隐藏页中的 SVG 尺寸在显示后可能需要重绘：切页时刷新一次当前页 */
    if (h === 'risk') AF.UI.renderRiskPage(S);
    if (h === 'ops') AF.UI.renderOps(S);
    if (h === 'query') { AF.UI.renderQuery(S); AF.UI.renderAmap(S); }
    if (h === 'spot') AF.UI.renderSpot(S);
    if (h === 'home') AF.UI.renderPortal(S);
    if (h === 'trip') AF.UI.renderTrip(S);
    if (h === 'eval') AF.UI.renderEval(S);
    if (h === 'advisor') AF.UI.renderAdvisor(S);
    if (h === 'me' && AF.Account) AF.Account.render(S);
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', route);

  /* ---------------- AI 顾问 ---------------- */
  const chatHistory = [];
  let advisorGreeted = false;   // 模块级：切换景点时重置，保证新景点重新给出欢迎语
  window.__askAdvisor = function (q) {
    q = (q || '').trim();
    if (!q) return;
    /* 若在其它页提问，跳转到顾问页 */
    if (S.page !== 'advisor') location.hash = '#/advisor';
    AF.UI.chatAppend('user', AF.UI.esc(q));
    const typing = AF.UI.chatAppend('bot', '<span class="typing"><i></i><i></i><i></i></span>');
    const bubble = typing.querySelector('.bubble');
    const log = AF.UI.$('chatLog');
    /* 本地规则引擎回答（后端不可用 / 未登录时的默认路径，保持原行为） */
    const answerLocal = () => {
      let html;
      try {
        html = AF.Advisor.answer(q, S);
      } catch (e) {
        html = '抱歉，我处理这个问题时出了点差错，请换个问法试试。';
        console.error(e);
      }
      bubble.innerHTML = html;
      log.scrollTop = log.scrollHeight;
      chatHistory.push({ q, at: S.sim.minute });
    };

    const api = AF.API;
    const useBackend = !!(api && api.state.online && api.state.user && AF.Account);
    if (!useBackend) {
      setTimeout(answerLocal, 420);
      return;
    }
    const spotAtAsk = S.spotId;
    api.chat(q, spotAtAsk, AF.Account.getConv()).then(res => {
      /* 提问后景点被切换：丢弃旧景点的回答，避免污染新景点会话 */
      if (S.spotId !== spotAtAsk) return;
      if (res.conversationId) AF.Account.setConv(res.conversationId);
      let html = AF.UI.esc(res.reply).replace(/\n/g, '<br>')
        + '<div class="advsrc">后端 Agent · 规则引擎（Spring Boot + MySQL）</div>';
      if (res.draft && res.draft.id) html += AF.Account.draftHtml(res.draft);
      bubble.innerHTML = html;
      if (res.draft && res.draft.id) AF.Account.bindDraft(bubble);
      log.scrollTop = log.scrollHeight;
      chatHistory.push({ q, at: S.sim.minute, via: 'backend' });
    }).catch(e => {
      if (S.spotId !== spotAtAsk) return;
      console.warn('[advisor] 后端问答不可用，回退本地规则引擎', e);
      if (AF.Account && AF.Account.toast) AF.Account.toast('后端问答不可用，已回退到本地规则引擎', 'err');
      answerLocal();
    });
  };

  function bindAdvisor() {
    const input = AF.UI.$('chatInput');
    AF.UI.$('chatSend').onclick = () => { window.__askAdvisor(input.value); input.value = ''; };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { window.__askAdvisor(input.value); input.value = ''; }
    });
    AF.UI.$('fabAdvisor').onclick = () => { location.hash = '#/advisor'; input.focus(); };
    /* 首次进入顾问页时给出欢迎语（advisorGreeted 为模块级，切景点时会重置） */
    window.addEventListener('hashchange', () => {
      if (location.hash.includes('advisor') && !advisorGreeted) {
        advisorGreeted = true;
        setTimeout(() => AF.UI.chatAppend('bot', AF.Advisor.aHello(AF.Advisor.ctx(S))), 150);
      }
    });
    if (location.hash.includes('advisor')) {
      advisorGreeted = true;
      setTimeout(() => AF.UI.chatAppend('bot', AF.Advisor.aHello(AF.Advisor.ctx(S))), 300);
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    AF.UI.$('btnPlay').onclick = () => (S.playing ? pause() : play());
    AF.UI.$('tbPlay').onclick = () => (S.playing ? pause() : play());
    AF.UI.$('btnStep').onclick = () => { pause(); stepOnce(); };
    AF.UI.$('btnReset').onclick = reset;
    AF.UI.$('speed').oninput = e => {
      S.speed = +e.target.value;
      AF.UI.$('speedVal').textContent = S.speed + '×';
      if (S.playing) { clearInterval(timer); timer = setInterval(tick, 1400 / S.speed); }
    };
    AF.UI.$('heatToggle').onchange = () => AF.UI.renderOps(S);
    AF.UI.$('riskHeat').onchange = () => AF.UI.renderRiskMap(S);

    AF.UI.$('btnReplan').onclick = () => {
      S.replan = AF.Router.replan(S.sim, S.touristPlan);
      S.touristPlan = S.replan.newPlan;
      AF.UI.renderTrip(S);
      AF.UI.renderRiskMap(S);
      if (S.replan.savedWait > 0) {
        pushAlert('yellow', `行程已重排，省 ${Math.round(S.replan.savedWait)} 分钟排队`, S.replan.reason);
      }
    };
    AF.UI.$('btnDiningAsk').onclick = () => {
      window.__askAdvisor('哪里吃饭不用排队？');
    };

    /* 详情页：跳去规划 / 问顾问 */
    const spotTrip = AF.UI.$('spotGoTrip');
    if (spotTrip) spotTrip.onclick = () => { location.hash = '#/trip'; };
    const spotAsk = AF.UI.$('spotAskAdvisor');
    if (spotAsk) spotAsk.onclick = () => { window.__askAdvisor(`${AF.CFG.name}现在人多吗？有什么风险要注意？`); };

    document.addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); S.playing ? pause() : play(); }
      if (e.code === 'ArrowRight') { pause(); stepOnce(); }
    });
  }

  /* ---------------- 启动 ---------------- */
  AF.Ico.hydrate();

  /* 初始景点：URL ?spotId= / ?spot= → localStorage → 默认第一个 */
  (function initSpot() {
    const q = new URLSearchParams(location.search);
    const hashQ = (location.hash.split('?')[1] || '');
    const hp = new URLSearchParams(hashQ);
    let sid = q.get('spotId') || q.get('spot') || hp.get('spotId') || null;
    if (!sid) { try { sid = localStorage.getItem('af.spot'); } catch (e) { /* 忽略 */ } }
    if (sid && AF.spotById(sid) && sid !== AF.CFG.spotId) {
      AF.CFG = AF.buildCfg(sid);
      AF._reachCache = null;
      S.spotId = sid;
      S.selected = AF.CFG.defaultZone;
      S.sim = new AF.Sim();
    }
    const spot = AF.spotById(S.spotId);
    document.body.dataset.theme = spot.theme;
    document.body.dataset.spot = spot.id;
  })();

  AF.UI.init(S);
  bind();
  bindAdvisor();
  if (AF.Account) AF.Account.init(S);
  AF.UI.applySpotChrome(S);
  AF.UI.renderEventChips(S, runEvent, refreshChipState);
  if (AF.WuhanMap) AF.WuhanMap.init('wuhanMapHost', S);
  refresh({ force: true });
  /* 首帧给一个可见的态势：推进到约 10:00，避免开场空园 */
  for (let i = 0; i < 8; i++) { S.sim.step(); S.metrics.observe(S.sim); }
  refresh({ force: true });

  /* 支持 ?go=15 直达某时刻（用于演示与截图复盘） */
  const goHour = parseFloat(new URLSearchParams(location.search).get('go'));
  if (isFinite(goHour)) {
    const target = Math.round((goHour * 60 - AF.CFG.openMin) / AF.CFG.tick);
    let guard = 0;
    while (S.sim.tick < target && guard++ < 60) {
      S.sim.step();
      S.metrics.observe(S.sim);
      refresh({ force: true });
    }
  }
  /* ---------------- 高德定位与实时天气 ---------------- */
  function loadAmap(force) {
    AF.AMapSvc.getFull(force).then(() => {
      if (S.page === 'query') AF.UI.renderAmap(S);
    }).catch(e => console.warn('[amap]', e.message));
  }
  const amapBtn = AF.UI.$('amapRefresh');
  if (amapBtn) {
    amapBtn.onclick = () => {
      amapBtn.disabled = true; amapBtn.textContent = '定位中…';
      AF.AMapSvc.getFull(true).then(() => AF.UI.renderAmap(S))
        .catch(e => console.warn('[amap]', e.message))
        .finally(() => { amapBtn.disabled = false; amapBtn.textContent = '刷新定位'; });
    };
  }
  /* 手动坐标：file:// 或定位被拒时的兜底（prompt 输入，localStorage 记忆） */
  const amapManualBtn = AF.UI.$('amapManual');
  if (amapManualBtn) {
    amapManualBtn.onclick = () => {
      const cur = AF.AMapSvc.manualCoords();
      const input = prompt('输入经纬度（格式：经度,纬度）。\n例如武汉黄鹤楼：114.30425,30.54465\n留空并确定 = 清除手动坐标，恢复自动定位。', cur ? `${cur.lng},${cur.lat}` : '114.30425,30.54465');
      if (input === null) return;                       // 取消
      const t = input.trim();
      if (!t) {
        AF.AMapSvc.setManualCoords(null).then(() => AF.UI.renderAmap(S));
        return;
      }
      const parts = t.split(/[,，\s]+/).map(parseFloat);
      if (parts.length < 2 || !parts.every(isFinite) || Math.abs(parts[0]) > 180 || Math.abs(parts[1]) > 90) {
        alert('格式不正确，请输入「经度,纬度」，例如 114.30425,30.54465');
        return;
      }
      amapManualBtn.disabled = true;
      AF.AMapSvc.setManualCoords(parts[0], parts[1]).then(() => AF.UI.renderAmap(S))
        .catch(e => console.warn('[amap]', e.message))
        .finally(() => { amapManualBtn.disabled = false; });
    };
  }
  loadAmap(false);
  /* 当前景点天气（按 adcode，独立于定位天气）
   * 带景点代际校验：回调返回时若已切换景点则丢弃，避免把旧景点数据画到新界面上 */
  if (AF.AMapSvc.spotWeather) {
    const gen0 = S.spotGen;
    AF.AMapSvc.spotWeather(AF.CFG.adcode).then(wx => {
      if (gen0 !== S.spotGen || !wx) return;
      AF.UI.renderAll(S);
    }).catch(e => console.warn('[amap:spotwx]', e.message));
  }
  /* 降级模式下仿真在推进，定时刷新面板保持数据一致 */
  setInterval(() => {
    if (!AF.AMapSvc._cache || AF.AMapSvc._cache.status === 'fallback') loadAmap(true);
  }, 60000);
  /* 真实时钟跨半小时/整点时，重绘与报时相关的面板（出行分析、天气条） */
  let lastHalf = Math.floor((AF.Trip ? AF.Trip.realMinute() : 0) / 30);
  setInterval(() => {
    const cur = Math.floor((AF.Trip ? AF.Trip.realMinute() : 0) / 30);
    if (cur === lastHalf) return;
    lastHalf = cur;
    try {
      if (S.page === 'spot') AF.UI.renderSpot(S);
      if (S.page === 'home') AF.UI.renderPortal(S);
      if (S.page === 'query') AF.UI.renderQuery(S);
    } catch (e) { console.warn('[clock]', e.message); }
  }, 20000);

  route();
  syncPlayBtns();
  /* 支持 ?ask=问题 直达提问（演示与调试用） */
  const askQ = new URLSearchParams(location.search).get('ask');
  if (askQ) setTimeout(() => window.__askAdvisor(askQ), 700);
  console.log('%c武汉智慧文旅原型已就绪', 'color:#C96F3B', '空格播放/暂停，→ 单步；?spotId= 切换景点');
})();
