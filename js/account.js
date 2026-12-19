/* ============================================================
 * account.js — 个人中心页（登录 / 我的行程 / 足迹印章 / 景点关注）
 *              以及行程保存、景点打卡、AI 草稿卡片等后端联动入口
 * ============================================================ */
(function () {
  window.AF = window.AF || {};
  let S0 = null;
  let renderSeq = 0;
  let convId = null;
  let convUserId = null;
  let toastTimer = null;

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const $ = id => document.getElementById(id);
  const on = (el, ev, fn) => { if (el) el.addEventListener(ev, fn); };

  function toast(msg, kind) {
    let el = $('afToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'afToast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'af-toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'af-toast ' + (kind || ''); }, 2800);
  }

  function refreshTopbar() {
    const txt = $('tbUserTxt'), dot = $('tbUserDot');
    if (!txt) return;
    const st = AF.API.state;
    if (st.user) {
      txt.textContent = st.user.nickname || st.user.username;
      dot.className = 'uc-dot on';
    } else if (st.online) {
      txt.textContent = '登录 / 注册';
      dot.className = 'uc-dot on';
    } else {
      txt.textContent = '后端未连接';
      dot.className = 'uc-dot off';
    }
  }

  function syncAdvBadge() {
    const el = $('advMode');
    if (!el) return;
    const st = AF.API.state;
    if (st.online && st.user) {
      el.textContent = '后端 Agent';
      el.className = 'advmode on';
      el.title = '问答由 Spring Boot 后端生成并写入 MySQL';
    } else if (st.online) {
      el.textContent = '本地规则';
      el.className = 'advmode';
      el.title = '登录后可使用后端 Agent；未登录时为本地规则引擎';
    } else {
      el.textContent = '本地规则';
      el.className = 'advmode';
      el.title = '后端未连接，使用浏览器端规则引擎';
    }
  }

  function requireLogin(action) {
    const st = AF.API.state;
    if (!st.online) {
      toast('后端服务未连接，暂无法' + action + '；当前仍可使用本地仿真', 'err');
      location.hash = '#/me';
      return false;
    }
    if (!st.user) {
      toast('请先登录后再' + action, 'err');
      location.hash = '#/me';
      return false;
    }
    return true;
  }

  /* ---------------- 出行规划页：保存当前行程 ---------------- */
  function saveCurrentTrip() {
    if (!requireLogin('保存行程')) return;
    const S = S0;
    const plan = S && S.touristPlan;
    if (!plan || !plan.stops || !plan.stops.length) {
      toast('当前没有可保存的行程（可能已闭园或尚未生成）', 'err');
      return;
    }
    const cfg = AF.CFG;
    const payload = {
      spotId: S.spotId,
      title: cfg.name + ' · ' + (plan.persona || '推荐') + '行程',
      persona: plan.persona || '',
      summary: '步行约 ' + Math.round(plan.walk || 0) + '′ · 排队约 ' + Math.round(plan.wait || 0) + '′ · 来自出行规划页',
      items: plan.stops.slice(0, 20).map((s, i) => ({
        seq: i + 1,
        arriveTime: AF.util.hhmm(s.arrive),
        title: String(s.name || '点位').slice(0, 100),
        stayMin: Math.max(0, Math.round(s.stay || 0)),
        queueMin: Math.max(0, Math.round(s.queue || 0)),
        tip: String(s.tip || '').slice(0, 255)
      }))
    };
    const btn = $('btnSaveTrip');
    if (btn) btn.disabled = true;
    AF.API.saveTrip(payload).then(t => {
      toast('已保存到我的行程（#' + t.id + '，' + t.items.length + ' 个点位），可在「个人中心」查看', 'ok');
    }).catch(e => toast(e.message || '保存失败', 'err'))
      .finally(() => { if (btn) btn.disabled = false; });
  }

  /* ---------------- 景点详情页：到此打卡 ---------------- */
  function checkinCurrentSpot() {
    if (!requireLogin('打卡')) return;
    const sid = S0.spotId;
    const btn = $('spotCheckin');
    if (btn) btn.disabled = true;
    AF.API.checkin(sid, '').then(r => {
      if (r.existed) toast('「' + r.stamp.name + '」已经打过卡啦', '');
      else toast('打卡成功：已点亮「' + r.stamp.name + '」印章（' + r.visited + '/' + r.total + '）', 'ok');
    }).catch(e => toast(e.message || '打卡失败', 'err'))
      .finally(() => { if (btn) btn.disabled = false; });
  }

  /* ---------------- 个人中心渲染 ---------------- */
  function offlineHtml() {
    return '<div class="panel meoffline">' +
      '<div class="phead"><h3>后端服务未连接</h3><span class="tag warn">离线模式</span></div>' +
      '<div class="pbody">' +
      '<p>当前页面仍以纯前端本地仿真完整运行（首页、景点、出行分析、AI 顾问、运营大屏等均不受影响）。要启用真实账号、行程保存、足迹印章与后端 Agent，请在 <code>prototype/backend</code> 目录启动 Spring Boot + MySQL：</p>' +
      '<pre class="mecode"># 1) 导入表结构与种子数据（首次）\nmysql -h 127.0.0.1 -P 3306 -u root -p &lt; backend/db/schema.sql\nmysql -h 127.0.0.1 -P 3306 -u root -p wuhan_tourism &lt; backend/db/seed.sql\n# 2) 启动后端（默认 8080 端口，读取环境变量 DB_*）\ncd backend\nmvn spring-boot:run</pre>' +
      '<p class="hint">若后端部署在其他地址，可在页面地址后加 <code>?api=http://127.0.0.1:8080</code>。接口说明与完整环境变量见 <code>backend/README.md</code>。</p>' +
      '<div style="margin-top:12px"><button class="btn primary" id="meRetry">重新检测后端</button></div>' +
      '</div></div>';
  }

  function authHtml() {
    return '<div class="megrid">' +
      '<div class="panel meauth">' +
      '<div class="phead"><h3 id="meAuthTitle">登录</h3><div class="metabs"><button type="button" class="metab on" data-mode="login">登录</button><button type="button" class="metab" data-mode="register">注册</button></div></div>' +
      '<div class="pbody">' +
      '<form id="meAuthForm" autocomplete="off" novalidate>' +
      '<label class="mefield"><span>用户名</span><input id="meUsername" name="username" type="text" required minlength="3" maxlength="20" placeholder="3-20 位字母、数字或下划线"></label>' +
      '<label class="mefield" id="meNickWrap" style="display:none"><span>昵称</span><input id="meNickname" type="text" maxlength="24" placeholder="展示昵称（可选）"></label>' +
      '<label class="mefield"><span>密码</span><input id="mePassword" name="password" type="password" required minlength="6" maxlength="32" placeholder="6-32 位密码"></label>' +
      '<div class="meerr" id="meErr"></div>' +
      '<div><button class="btn primary" id="meSubmit" type="submit">登录</button></div>' +
      '</form>' +
      '<p class="hint" style="margin-top:12px">密码以 BCrypt 哈希存入 MySQL，登录后签发 JWT（默认 2 小时有效）。这是演示环境，请勿使用你的常用密码。</p>' +
      '</div></div>' +
      '<div class="panel">' +
      '<div class="phead"><h3>接入后能做什么</h3><span class="tag live">MySQL</span></div>' +
      '<div class="pbody">' +
      '<div class="brief"><span class="bi tx">行程</span><span class="bt">在「出行规划」页一键保存推荐行程到 user_trip / trip_item</span></div>' +
      '<div class="brief"><span class="bi tx">足迹</span><span class="bt">在景点详情页或本页点亮六枚印章（user_footprint）</span></div>' +
      '<div class="brief"><span class="bi tx">关注</span><span class="bt">按景点设置负载率提醒阈值（user_subscription）</span></div>' +
      '<div class="brief"><span class="bi tx">Agent</span><span class="bt">AI 顾问改走 Spring Boot 后端：读取 MySQL 快照与个人数据作答，行程只生成待确认草稿（ai_draft），确认后才入库</span></div>' +
      '</div></div></div>';
  }

  function tripHtml(t) {
    const src = t.source === 'AI_DRAFT' ? '<span class="tag live">顾问草稿确认</span>' : '<span class="tag">手动保存</span>';
    const items = (t.items || []).map(it =>
      '<div class="tripitem-row"><span class="ti-t">' + esc(it.arriveTime) + '</span><span class="ti-n">' + esc(it.title) + '</span>' +
      '<span class="ti-m">' + (it.stayMin ? '停留 ' + it.stayMin + '′' : '') + (it.queueMin ? ' · 排队 ' + it.queueMin + '′' : '') + '</span></div>'
    ).join('');
    return '<div class="metrip" data-id="' + t.id + '">' +
      '<div class="metrip-h"><div><b>' + esc(t.title) + '</b> <span class="hint">' + esc(t.spotName || t.spotId) + (t.persona ? ' · ' + esc(t.persona) : '') + '</span></div>' +
      '<div class="metrip-r">' + src + '<button class="btn sm ghost metrip-del" data-id="' + t.id + '">删除</button></div></div>' +
      (t.summary ? '<div class="hint metrip-sum">' + esc(t.summary) + '</div>' : '') +
      '<div class="metrip-items">' + (items || '<span class="hint">无点位</span>') + '</div>' +
      '</div>';
  }

  function stampHtml(st) {
    const on = !!st.visitedAt;
    const d = on ? new Date(st.visitedAt) : null;
    const dateStr = d && !isNaN(d.getTime()) ? (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')) : '';
    return '<button type="button" class="stamp' + (on ? ' on' : '') + '" data-spot="' + esc(st.spotId) + '"' + (on ? ' disabled' : '') + ' title="' + (on ? '已打卡' : '点击打卡点亮印章') + '">' +
      '<span class="st-seal">' + esc(st.seal) + '</span>' +
      '<span class="st-name">' + esc(st.name) + '</span>' +
      '<span class="st-meta">' + (on ? dateStr : '点亮印章') + '</span></button>';
  }

  function subHtml(s) {
    return '<div class="subrow" data-id="' + s.id + '">' +
      '<span class="st-seal sm">' + esc(s.seal) + '</span><b>' + esc(s.spotName) + '</b>' +
      '<span class="hint">阈值 ' + s.crowdThreshold + '%</span>' +
      '<button class="btn sm ghost subdel" data-id="' + s.id + '">取消关注</button></div>';
  }

  function loggedInHtml(user, trips, fp, subs) {
    return '<div class="mebar panel"><div class="pbody mebar-in">' +
      '<div class="meuser"><span class="meavatar">' + esc(String(user.nickname || user.username).slice(0, 1)) + '</span>' +
      '<div><b>' + esc(user.nickname || user.username) + '</b><span class="hint">@' + esc(user.username) + ' · 角色 ' + esc(user.role) + '</span></div>' +
      '<span class="tag live">后端已连接 · MySQL</span></div>' +
      '<div class="meacts"><a class="btn sm" href="#/advisor">问 AI 顾问</a><a class="btn sm" href="#/trip">出行规划</a><button class="btn sm ghost" id="meLogout">退出登录</button></div>' +
      '</div></div>' +
      '<div class="megrid">' +
      '<div class="panel"><div class="phead"><h3>我的行程</h3><span class="hint">共 ' + trips.length + ' 条 · 来自 MySQL</span></div>' +
      '<div class="pbody" id="meTrips">' + (trips.length ? trips.map(tripHtml).join('') : '<p class="empty">还没有保存的行程。可在「出行规划」点「保存到我的行程」，或在 AI 顾问里生成草稿并确认。</p>') + '</div></div>' +
      '<div class="stack">' +
      '<div class="panel"><div class="phead"><h3>足迹印章</h3><span class="hint">' + fp.visited + '/' + fp.total + ' 已点亮</span></div>' +
      '<div class="pbody"><div class="stampwall">' + fp.stamps.map(stampHtml).join('') + '</div>' +
      '<p class="hint" style="margin-top:10px">点击未点亮的印章即可打卡（同一景点重复打卡幂等）。</p></div></div>' +
      '<div class="panel"><div class="phead"><h3>景点关注</h3><span class="hint">保存负载率提醒阈值</span></div>' +
      '<div class="pbody">' +
      '<div class="subform"><select id="meSubSpot">' + AF.SPOTS.map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('') + '</select>' +
      '<input id="meSubThreshold" type="number" min="10" max="100" value="80" title="负载率阈值（%）"><span class="hint">%</span>' +
      '<button class="btn sm primary" id="meSubAdd" type="button">关注</button></div>' +
      '<div class="sublist" id="meSubList">' + (subs.length ? subs.map(subHtml).join('') : '<p class="empty">暂未关注任何景点。</p>') + '</div>' +
      '</div></div></div></div>';
  }

  function bindRetry() {
    on($('meRetry'), 'click', () => {
      const b = $('meRetry'); if (b) { b.disabled = true; b.textContent = '检测中…'; }
      AF.API.init().finally(() => render(S0));
    });
  }

  function bindAuth() {
    let mode = 'login';
    const root = $('meRoot');
    if (!root) return;
    root.querySelectorAll('.metab').forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        root.querySelectorAll('.metab').forEach(b => b.classList.toggle('on', b === btn));
        const title = $('meAuthTitle'); if (title) title.textContent = mode === 'register' ? '注册账号' : '登录';
        const nickWrap = $('meNickWrap'); if (nickWrap) nickWrap.style.display = mode === 'register' ? '' : 'none';
        const submit = $('meSubmit'); if (submit) submit.textContent = mode === 'register' ? '注册并登录' : '登录';
        const err = $('meErr'); if (err) err.textContent = '';
      });
    });
    const form = $('meAuthForm');
    on(form, 'submit', ev => {
      ev.preventDefault();
      const username = ($('meUsername').value || '').trim();
      const password = $('mePassword').value || '';
      const nickname = ($('meNickname') && $('meNickname').value || '').trim();
      const errEl = $('meErr');
      errEl.textContent = '';
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) { errEl.textContent = '用户名需为 3-20 位字母、数字或下划线'; return; }
      if (password.length < 6 || password.length > 32) { errEl.textContent = '密码长度需为 6-32 位'; return; }
      const btn = $('meSubmit');
      btn.disabled = true; btn.textContent = mode === 'register' ? '注册中…' : '登录中…';
      const p = mode === 'register' ? AF.API.register(username, password, nickname) : AF.API.login(username, password);
      p.then(() => {
        toast(mode === 'register' ? '注册成功，已自动登录' : '登录成功', 'ok');
        render(S0);
      }).catch(e => {
        errEl.textContent = e.message || '操作失败，请重试';
        btn.disabled = false; btn.textContent = mode === 'register' ? '注册并登录' : '登录';
      });
    });
  }

  function bindLoggedIn(root) {
    const refresh = () => render(S0);
    on($('meLogout'), 'click', () => {
      AF.API.logout();
      toast('已退出登录', '');
      refresh();
    });
    root.querySelectorAll('.metrip-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        btn.disabled = true;
        AF.API.deleteTrip(id).then(() => { toast('行程已删除', 'ok'); refresh(); })
          .catch(e => { btn.disabled = false; toast(e.message || '删除失败', 'err'); });
      });
    });
    root.querySelectorAll('.stamp:not(.on)').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.spot;
        btn.disabled = true;
        AF.API.checkin(sid, '').then(r => {
          toast(r.existed ? '该景点已经打过卡啦' : '打卡成功，已点亮「' + r.stamp.name + '」印章', r.existed ? '' : 'ok');
          refresh();
        }).catch(e => { btn.disabled = false; toast(e.message || '打卡失败', 'err'); });
      });
    });
    on($('meSubAdd'), 'click', () => {
      const spotId = $('meSubSpot').value;
      const threshold = parseInt($('meSubThreshold').value, 10);
      if (!(threshold >= 10 && threshold <= 100)) { toast('阈值需为 10-100 的整数', 'err'); return; }
      AF.API.subscribe(spotId, threshold).then(() => { toast('已关注并保存阈值 ' + threshold + '%', 'ok'); refresh(); })
        .catch(e => toast(e.message || '关注失败', 'err'));
    });
    root.querySelectorAll('.subdel').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.disabled = true;
        AF.API.unsubscribe(btn.dataset.id).then(() => { toast('已取消关注', 'ok'); refresh(); })
          .catch(e => { btn.disabled = false; toast(e.message || '操作失败', 'err'); });
      });
    });
  }

  function render(S) {
    S0 = S || S0;
    const root = $('meRoot');
    if (!root) return;
    const st = AF.API.state;
    if (!st.online) {
      if (!st.checked) {
        root.innerHTML = '<div class="panel"><div class="pbody"><p class="empty">正在检测后端服务…</p></div></div>';
        return;
      }
      root.innerHTML = offlineHtml();
      bindRetry();
      return;
    }
    if (!st.user) {
      root.innerHTML = authHtml();
      bindAuth();
      return;
    }
    const seq = ++renderSeq;
    root.innerHTML = '<div class="panel"><div class="pbody"><p class="empty">正在从后端读取你的数据…</p></div></div>';
    Promise.all([
      AF.API.listTrips().then(v => ({ ok: true, v }), e => ({ ok: false, e: e })),
      AF.API.getFootprints().then(v => ({ ok: true, v }), e => ({ ok: false, e: e })),
      AF.API.listSubs().then(v => ({ ok: true, v }), e => ({ ok: false, e: e }))
    ]).then(res => {
      if (seq !== renderSeq || !S0 || S0.page !== 'me') return;
      const bad = res.find(r => !r.ok);
      if (bad) {
        if (bad.e && bad.e.status === 401) { render(S0); return; }
        root.innerHTML = '<div class="panel"><div class="pbody"><p class="empty">读取个人数据失败：' + esc(bad.e && bad.e.message || '未知错误') + '</p>' +
          '<div style="margin-top:10px"><button class="btn primary" id="meRetry">重试</button></div></div></div>';
        bindRetry();
        return;
      }
      const trips = res[0].v, fp = res[1].v, subs = res[2].v;
      root.innerHTML = loggedInHtml(AF.API.state.user, trips, fp, subs);
      bindLoggedIn(root);
    });
  }

  /* ---------------- AI 草稿卡片 ---------------- */
  function draftHtml(d) {
    const p = d.payload || {};
    const items = p.items || [];
    const names = items.map(it => (it.arriveTime || '') + ' ' + (it.title || '')).join(' → ');
    return '<div class="draftbox" data-draft="' + d.id + '">' +
      '<div class="draft-h"><b>待确认草稿 #' + d.id + '</b><span class="tag warn">PENDING</span></div>' +
      '<div class="draft-t"><b>' + esc(p.title || 'AI 建议行程') + '</b>' + (p.summary ? ' · ' + esc(p.summary) : '') + '</div>' +
      '<div class="draft-i">' + esc(names) + '</div>' +
      '<div class="draft-a"><button class="btn sm primary draft-ok" data-id="' + d.id + '">确认保存到我的行程</button>' +
      '<button class="btn sm draft-no" data-id="' + d.id + '">取消</button></div></div>';
  }

  function bindDraft(scope) {
    if (!scope) return;
    scope.querySelectorAll('.draft-ok').forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        const box = btn.closest('.draftbox');
        btn.disabled = true;
        AF.API.confirmDraft(btn.dataset.id).then(r => {
          toast('草稿已确认，已保存为行程 #' + r.trip.id + '（' + r.trip.items.length + ' 个点位）', 'ok');
          if (box) {
            box.classList.add('done');
            const tag = box.querySelector('.tag'); if (tag) { tag.textContent = 'CONFIRMED'; tag.className = 'tag live'; }
            const acts = box.querySelector('.draft-a');
            if (acts) acts.innerHTML = '<span class="draft-done">已保存为行程 #' + r.trip.id + ' · <a href="#/me">去个人中心查看</a></span>';
          }
        }).catch(e => {
          btn.disabled = false;
          toast(e.message || '确认失败', 'err');
        });
      });
    });
    scope.querySelectorAll('.draft-no').forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        const box = btn.closest('.draftbox');
        btn.disabled = true;
        AF.API.cancelDraft(btn.dataset.id).then(() => {
          toast('已取消该草稿，不会写入行程', '');
          if (box) {
            box.classList.add('cancel');
            const tag = box.querySelector('.tag'); if (tag) { tag.textContent = 'CANCELLED'; tag.className = 'tag'; }
            const acts = box.querySelector('.draft-a');
            if (acts) acts.innerHTML = '<span class="draft-done">已取消，不会写入行程</span>';
          }
        }).catch(e => {
          btn.disabled = false;
          toast(e.message || '取消失败', 'err');
        });
      });
    });
  }

  /* ---------------- 初始化 ---------------- */
  function init(S) {
    S0 = S;
    on($('tbUser'), 'click', () => { location.hash = '#/me'; });
    on($('btnSaveTrip'), 'click', saveCurrentTrip);
    on($('spotCheckin'), 'click', checkinCurrentSpot);
    AF.API.onChange(() => {
      const uid = AF.API.state.user ? AF.API.state.user.id : null;
      if (uid !== convUserId) { convUserId = uid; convId = null; }
      refreshTopbar();
      syncAdvBadge();
      if (S0 && S0.page === 'me') render(S0);
    });
    refreshTopbar();
    syncAdvBadge();
    AF.API.init().then(() => {
      refreshTopbar();
      syncAdvBadge();
      if (S0 && S0.page === 'me') render(S0);
    });
  }

  AF.Account = {
    init: init,
    render: render,
    refreshTopbar: refreshTopbar,
    syncAdvBadge: syncAdvBadge,
    toast: toast,
    onSpotChanged: () => { refreshTopbar(); syncAdvBadge(); },
    getConv: () => convId,
    setConv: id => { convId = id || null; },
    resetConversation: () => { convId = null; },
    draftHtml: draftHtml,
    bindDraft: bindDraft
  };
})();
