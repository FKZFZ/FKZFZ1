/* ============================================================
 * api.js — 可选后端客户端（Spring Boot + MySQL）
 * 约定：后端可达时启用真实账号 / 行程 / 足迹 / 关注 / Agent 能力；
 *       不可达或未登录时由各调用方回退到原有纯前端本地仿真，不报错、不阻塞。
 * 后端地址解析顺序：?api=... → localStorage(af.api.base) → 本机默认 http://127.0.0.1:8080
 * 公网静态托管（GitHub Pages 等）默认不猜测后端地址，保持离线降级。
 * ============================================================ */
(function () {
  window.AF = window.AF || {};
  const LS_TOKEN = 'af.api.token';
  const LS_BASE = 'af.api.base';

  function storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storageSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* 忽略隐私模式限制 */ } }

  function defaultBase() {
    const h = location.hostname;
    if (location.protocol === 'file:' || h === 'localhost' || h === '127.0.0.1') return 'http://127.0.0.1:8080';
    return '';
  }
  function resolveBase() {
    let q = null;
    try { q = new URLSearchParams(location.search).get('api'); } catch (e) { /* 忽略 */ }
    if (q !== null) {
      const v = q.trim().replace(/\/+$/, '');
      storageSet(LS_BASE, v);
      return v;
    }
    return storageGet(LS_BASE) || defaultBase();
  }

  const state = {
    base: resolveBase(),
    online: false,
    checked: false,
    token: storageGet(LS_TOKEN),
    user: null,
    lastError: ''
  };
  const listeners = [];

  function notify() {
    listeners.forEach(fn => { try { fn(state); } catch (e) { console.warn('[api] listener', e); } });
  }

  function setSession(token, user) {
    state.token = token || null;
    state.user = user || null;
    storageSet(LS_TOKEN, state.token);
    notify();
  }
  function clearSession() {
    const had = !!(state.token || state.user);
    state.token = null;
    state.user = null;
    storageSet(LS_TOKEN, null);
    if (had) notify();
  }

  async function request(method, path, body, opts) {
    opts = opts || {};
    if (!state.base) throw new Error('未配置后端地址（可在地址栏加 ?api=http://127.0.0.1:8080）');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeout || 8000);
    let res;
    try {
      res = await fetch(state.base + path, {
        method: method,
        headers: Object.assign(
          body !== undefined ? { 'Content-Type': 'application/json' } : {},
          state.token ? { Authorization: 'Bearer ' + state.token } : {}
        ),
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctl.signal
      });
    } catch (e) {
      clearTimeout(timer);
      state.online = false;
      state.lastError = 'unreachable';
      notify();
      throw new Error(e && e.name === 'AbortError' ? '后端响应超时' : '无法连接后端服务');
    }
    clearTimeout(timer);
    let json = null;
    try { json = await res.json(); } catch (e) { /* 非 JSON 响应 */ }
    if (res.status === 401 && !opts.keepSession) {
      clearSession();
    }
    if (!res.ok || !json || json.code !== 0) {
      const err = new Error((json && json.message) || ('请求失败（HTTP ' + res.status + '）'));
      err.status = res.status;
      err.code = json && json.code;
      throw err;
    }
    return json.data;
  }

  async function health(opts) {
    opts = opts || {};
    if (!state.base) {
      state.online = false; state.checked = true; state.lastError = 'no-base'; notify();
      return false;
    }
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), opts.timeout || 1800);
      const res = await fetch(state.base + '/api/health', { signal: ctl.signal });
      clearTimeout(timer);
      const json = await res.json().catch(() => null);
      state.online = !!(res.ok && json && json.code === 0 && json.data && json.data.status === 'UP');
      state.lastError = state.online ? '' : 'health-check-failed';
    } catch (e) {
      state.online = false;
      state.lastError = 'unreachable';
    }
    state.checked = true;
    notify();
    return state.online;
  }

  async function init() {
    const ok = await health({ timeout: 1800 });
    if (ok && state.token) {
      try {
        const u = await request('GET', '/api/auth/me', undefined, { timeout: 4000 });
        state.user = u;
        notify();
      } catch (e) {
        if (e.status === 401) state.user = null;
      }
    }
    return state.online;
  }

  async function login(username, password) {
    const d = await request('POST', '/api/auth/login', { username: username, password: password });
    state.online = true;
    state.token = d.token;
    storageSet(LS_TOKEN, d.token);
    state.user = d.user;
    notify();
    return d.user;
  }

  async function register(username, password, nickname) {
    const payload = { username: username, password: password };
    if (nickname) payload.nickname = nickname;
    const d = await request('POST', '/api/auth/register', payload);
    state.online = true;
    state.token = d.token;
    storageSet(LS_TOKEN, d.token);
    state.user = d.user;
    notify();
    return d.user;
  }

  window.AF.API = {
    state: state,
    init: init,
    health: health,
    onChange: fn => { if (typeof fn === 'function') listeners.push(fn); },
    getBase: () => state.base,
    isLoggedIn: () => !!state.user,
    setSession: setSession,
    logout: clearSession,
    login: login,
    register: register,
    me: () => request('GET', '/api/auth/me'),

    listSpots: () => request('GET', '/api/spots'),

    listTrips: () => request('GET', '/api/trips'),
    saveTrip: payload => request('POST', '/api/trips', payload),
    deleteTrip: id => request('DELETE', '/api/trips/' + id),

    getFootprints: () => request('GET', '/api/footprints'),
    checkin: (spotId, note) => request('POST', '/api/footprints', { spotId: spotId, note: note || undefined }),

    listSubs: () => request('GET', '/api/subscriptions'),
    subscribe: (spotId, crowdThreshold) => request('POST', '/api/subscriptions', { spotId: spotId, crowdThreshold: crowdThreshold }),
    unsubscribe: id => request('DELETE', '/api/subscriptions/' + id),

    chat: (message, spotId, conversationId) => request('POST', '/api/advisor/chat',
      { message: message, spotId: spotId, conversationId: conversationId || undefined }),
    confirmDraft: id => request('POST', '/api/advisor/drafts/' + id + '/confirm'),
    cancelDraft: id => request('POST', '/api/advisor/drafts/' + id + '/cancel')
  };
})();
