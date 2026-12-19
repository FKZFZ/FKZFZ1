/* ============================================================
 * amap.js — 高德「实时定位 + 实时天气」接入层
 * ------------------------------------------------------------
 * 双通道设计：
 *   A. 浏览器端（本原型实际运行路径）
 *      定位：HTML5 Geolocation（需 HTTPS/localhost 且用户授权）
 *            → 拿到经纬度后调 JS API 逆地理编码得到详细地址 + adcode
 *      天气：JS API AMap.Weather.getLive(adcode)
 *      无 Key / 未授权 / 断网时 → 自动降级为仿真天气，status='fallback'
 *   B. 服务端（生产落地路径，本文件内附 REST 契约说明与 Node 参考实现）
 *      定位：客户端上报经纬度 → /v3/geocode/regeo 逆解析
 *            或 /v3/ip 做 IP 城市级兜底定位
 *      天气：/v3/weather/weatherInfo?city=<adcode>&extensions=base
 *
 * ★ Key 配置（三选一，优先级从高到低）：
 *   1) URL 参数：index.html?amapkey=你的Key
 *   2) 页面注入：window.AMAP_CONFIG = { key: '...', securityJsCode: '...' }
 *   3) 直接改下面 CFG.key
 *   申请：https://console.amap.com/dev/key/app
 *   浏览器端用「Web端(JS API)」类型 Key；服务端 REST 用「Web服务」类型 Key。
 *   JS API 2.0 若开启了数字安全校验，securityJsCode 必填。
 * ============================================================ */
(function () {
  const AF = window.AF;

  const CFG = {
    key: '',                       // ← 留 Key 位：Web端(JS API) Key
    securityJsCode: '',            // ← 可选：JS API 安全密钥
    jsApiVer: '2.0',
    timeoutMs: 8000,               // 定位/天气单步超时
    cacheSec: 300,                 // 结果缓存 5 分钟，避免频繁配额消耗
    rest: {
      regeo: 'https://restapi.amap.com/v3/geocode/regeo',
      ip: 'https://restapi.amap.com/v3/ip',
      weather: 'https://restapi.amap.com/v3/weather/weatherInfo'
    }
  };

  /* 高德 REST 常见错误码 → 人话（info 字段可能变，以 infocode 为准） */
  const ERR_MAP = {
    10001: 'KEY 不正确或已过期',
    10002: '没有权限使用相应的服务',
    10003: '访问已超出日访问量上限',
    10004: '单位时间访问过于频繁（QPS 超限）',
    10005: 'IP 白名单校验失败',
    10009: '请求 Key 与绑定平台不符（Web服务 Key 调了 JS API 或反之）',
    10012: '权限不足，服务请求被拒绝',
    10013: 'Key 被删除',
    10014: 'QPS 超限',
    10015: '路由规划量超限',
    10019: '访问已超出日访问量上限',
    10020: '访问已超出日访问量上限',
    10021: '访问已超出日访问量上限',
    10044: '接口地址非法',
    10045: '请求服务响应状态异常',
    20000: '请求参数非法',
    20001: '缺少必填参数',
    20800: '规划点不可达',
    30000: '引擎请求响应异常'
  };

  const GEO_ERR = {
    1: '用户拒绝了定位授权（浏览器权限被拒）',
    2: '无法获取位置（GPS/网络定位均不可用）',
    3: '定位超时'
  };

  const AMapMod = {
    CFG,
    ERR_MAP,
    _cache: null,          // { ts, location, weather, status }
    _jsApiReady: false,
    _jsApiFailed: false,

    /* ---------- 工具 ---------- */
    getKey() {
      const q = new URLSearchParams(location.search).get('amapkey');
      const win = window.AMAP_CONFIG || {};
      return (q || win.key || CFG.key || '').trim();
    },
    hasKey() { return !!this.getKey(); },

    _ts() {
      const d = new Date();
      const p = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    },

    /* ---------- JS API 动态加载（无 Key 直接跳过，不产生网络请求） ---------- */
    loadJsApi() {
      return new Promise((resolve, reject) => {
        if (this._jsApiReady) return resolve(window.AMap);
        if (this._jsApiFailed) return reject(new Error('AMAP_JSAPI_UNAVAILABLE'));
        const key = this.getKey();
        if (!key) { this._jsApiFailed = true; return reject(new Error('AMAP_NO_KEY')); }
        if (window.AMap) { this._jsApiReady = true; return resolve(window.AMap); }
        const win = window.AMAP_CONFIG || {};
        if (win.securityJsCode || CFG.securityJsCode) {
          window._AMapSecurityConfig = { securityJsCode: win.securityJsCode || CFG.securityJsCode };
        }
        const s = document.createElement('script');
        s.src = `https://webapi.amap.com/maps?v=${CFG.jsApiVer}&key=${encodeURIComponent(key)}&plugin=AMap.Geolocation,AMap.Geocoder,AMap.Weather,AMap.Marker,AMap.InfoWindow,AMap.Scale`;
        s.onload = () => { this._jsApiReady = true; resolve(window.AMap); };
        s.onerror = () => { this._jsApiFailed = true; reject(new Error('AMAP_JSAPI_LOAD_FAILED 网络不可达或 Key 无效')); };
        const t = setTimeout(() => { if (!this._jsApiReady) { this._jsApiFailed = true; reject(new Error('AMAP_JSAPI_TIMEOUT')); } }, CFG.timeoutMs + 2000);
        s.onload && s.addEventListener('load', () => clearTimeout(t));
        document.head.appendChild(s);
      });
    },

    /* ---------- 定位：手动坐标优先 → 浏览器 Geolocation → 逆地理编码 ---------- */
    async locate() {
      /* 0) 手动坐标（URL ?lng=&lat= 或页面输入框）：file:// 与演示现场的兜底通道 */
      const manual = this.manualCoords();

      /* 1) 浏览器原生定位（HTTPS/localhost 且用户授权） */
      const pos = manual ? { coords: { latitude: manual.lat, longitude: manual.lng }, timestamp: Date.now() }
        : await new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error('GEO_UNSUPPORTED 当前浏览器不支持定位'));
        if (location.protocol === 'file:') {
          /* file:// 下 Chrome 允许定位但精度差，且部分浏览器直接拒绝——如实降级 */
          console.warn('[amap] file:// 协议下浏览器定位能力受限，建议经 http://localhost 访问，或使用手动坐标');
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false, timeout: CFG.timeoutMs, maximumAge: 60000
        });
      }).catch(err => {
        const msg = err && err.code ? (GEO_ERR[err.code] || err.message) : (err.message || String(err));
        const e = new Error('LOCATE_FAILED ' + msg);
        e.code = err.code || 0;
        throw e;
      });

      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      const fixedAt = new Date(pos.timestamp || Date.now());
      const p2 = n => String(n).padStart(2, '0');
      const locateTime = `${fixedAt.getFullYear()}-${p2(fixedAt.getMonth() + 1)}-${p2(fixedAt.getDate())} ${p2(fixedAt.getHours())}:${p2(fixedAt.getMinutes())}:${p2(fixedAt.getSeconds())}`;

      /* 2) 逆地理编码：拿详细地址 + adcode（天气接口的入参） */
      let address = `约 ${lat.toFixed(4)}, ${lng.toFixed(4)}（未能逆解析）`;
      let adcode = '', city = '';
      try {
        const AMap = await this.loadJsApi();
        const geocoder = new AMap.Geocoder();
        const res = await new Promise((resolve, reject) => {
          geocoder.getAddress([lng, lat], (st, r) => {
            (st === 'complete' && r.info === 'OK') ? resolve(r) : reject(new Error('REGEO_FAILED ' + ((r && r.info) || st)));
          });
        });
        const rc = res.regeocode;
        address = rc.formattedAddress || address;
        const ac = rc.addressComponent || {};
        adcode = ac.adcode || '';
        city = ac.city || ac.province || '';
      } catch (e) {
        /* 逆解析失败不致命：保留经纬度，天气接口退化为无城市 */
        console.warn('[amap]', e.message);
      }

      return { lng, lat, address, city, adcode, locateTime, source: manual ? 'manual' : 'browser-geolocation' };
    },

    /* ---------- 手动坐标：localStorage 持久化，URL ?lng=&lat= 一次性 ---------- */
    manualCoords() {
      const q = new URLSearchParams(location.search);
      const qlng = parseFloat(q.get('lng')), qlat = parseFloat(q.get('lat'));
      if (isFinite(qlng) && isFinite(qlat)) return { lng: qlng, lat: qlat };
      try {
        const s = JSON.parse(localStorage.getItem('amap.manual.coords') || 'null');
        if (s && isFinite(s.lng) && isFinite(s.lat)) return s;
      } catch (e) { /* file:// 下 localStorage 可能不可用，忽略 */ }
      return null;
    },
    setManualCoords(lng, lat) {
      try {
        if (lng === null) localStorage.removeItem('amap.manual.coords');
        else localStorage.setItem('amap.manual.coords', JSON.stringify({ lng, lat }));
      } catch (e) { console.warn('[amap] localStorage 不可用，手动坐标仅本次生效'); }
      this._cache = null;               // 清缓存强制重取
      return this.getFull(true);
    },

    /* ---------- 天气：JS API 实况天气 ---------- */
    async weather(adcodeOrCity) {
      const AMap = await this.loadJsApi();
      const wx = new AMap.Weather();
      const live = await new Promise((resolve, reject) => {
        wx.getLive(adcodeOrCity, (err, data) => err ? reject(new Error('WEATHER_FAILED ' + err)) : resolve(data));
      });
      /* JS API LiveResult 字段：province/city/adcode/weather(现象文字)/temperature(℃)/
       * windDirection(风向文字)/windPower(风力等级文字)/humidity(%)/reportTime(发布时间) */
      return {
        city: live.city, adcode: live.adcode,
        weather: live.weather,                 // 天气现象：晴/多云/小雨…
        temperature: Number(live.temperature), // 实时温度 ℃
        humidity: Number(live.humidity),       // 湿度 %
        windDirection: live.windDirection,     // 风向：东南
        windPower: live.windPower,             // 风力：≤3 级
        reportTime: live.reportTime            // 数据发布时间（高德口径）
      };
    },

    /* ---------- 当前景点天气：按景点 adcode 直接查（不依赖用户定位） ----------
     * 与用户定位天气相互独立：用户可能在深圳，看的是武汉黄鹤楼天气。
     * 结果按 adcode 缓存 5 分钟。 */
    _spotWx: {},
    async spotWeather(adcode) {
      if (!adcode) return null;
      const c = this._spotWx[adcode];
      if (c && Date.now() - c.ts < CFG.cacheSec * 1000) return c.wx;
      if (navigator.onLine === false || !this.hasKey()) {
        /* 无网络/无 Key：降级为仿真天气（口径与页面一致），不缓存以便恢复后刷新 */
        return null;
      }
      try {
        const wx = await this.weather(adcode);
        this._spotWx[adcode] = { ts: Date.now(), wx };
        return wx;
      } catch (e) {
        console.warn('[amap:spotWeather]', e.message);
        return null;
      }
    },
    /* 读取某景点 adcode 的实时天气缓存（同步，供渲染层用） */
    getSpotWeather(adcode) {
      const c = this._spotWx[adcode];
      return c ? c.wx : null;
    },

    /* ---------- 一键获取：定位 + 天气（带缓存与降级） ----------
     * 返回 { status:'live'|'fallback'|'offline', location|null, weather|null, note } */
    async getFull(force) {
      if (!force && this._cache && Date.now() - this._cache.ts < CFG.cacheSec * 1000) return this._cache;

      const fallback = (note) => {
        const w = this.simWeather();
        const out = { status: 'fallback', ts: Date.now(), location: null, weather: w, note };
        this._cache = out; return out;
      };

      if (navigator.onLine === false) return fallback('当前无网络，展示园区仿真天气');
      if (!this.hasKey()) return fallback('未配置高德 Key，展示园区仿真天气（配置方式见 js/amap.js 头部说明）');

      try {
        const loc = await this.locate();
        let wx = null;
        try {
          wx = await this.weather(loc.adcode || loc.city);
        } catch (e) {
          /* 定位成功但天气失败：仍返回位置信息 */
          const out = { status: 'partial', ts: Date.now(), location: loc, weather: this.simWeather(), note: '定位成功，天气接口报错：' + e.message };
          this._cache = out; return out;
        }
        const out = { status: 'live', ts: Date.now(), location: loc, weather: wx, note: '' };
        this._cache = out; return out;
      } catch (e) {
        return fallback(e.message);
      }
    },

    /* ---------- 降级数据：取当前仿真 tick 的园区天气，口径与页面一致 ---------- */
    simWeather() {
      const sim = window.__S && window.__S.sim;
      if (!sim) return null;
      const w = sim.history.length ? sim.history[sim.history.length - 1].weather : AF.interpWeather(sim.minute);
      if (!w) return null;
      const cond = w.rain >= 6 ? '强降雨' : w.rain >= 2 ? '中雨' : w.rain >= 0.4 ? '小雨' : w.vis <= 6 ? '多云' : '晴';
      return {
        weather: cond + '（仿真）', temperature: Math.round(w.temp), humidity: Math.round(60 + w.rain * 6),
        windDirection: '东南', windPower: `≤${Math.max(1, Math.round(w.wind))} 级`,
        reportTime: `仿真时刻 ${AF.util.hhmm(sim.minute)}`, _sim: true
      };
    },

    /* ============================================================
     * 服务端 REST 参考实现（Node，生产落地用「Web服务」类型 Key）
     * ------------------------------------------------------------
     * 入参：
     *   定位(逆解析)：GET /v3/geocode/regeo?key=K&location=lng,lat
     *                 [&extensions=all 返回 POI/道路] [&radius=1000]
     *   定位(IP兜底)：GET /v3/ip?key=K[&ip=x.x.x.x]（不传 ip 用请求方公网 IP，
     *                 精度到城市，内网/代理下不可靠，只作最后兜底）
     *   天气：GET /v3/weather/weatherInfo?key=K&city=<adcode>&extensions=base
     *         extensions=forecast 为未来 4 天预报
     * 关键返回字段：
     *   regeo → regeocode.formattedAddress / addressComponent.adcode / .city / .district
     *   ip    → province / city / adcode（city 可能为空数组，表示无法定位到市）
     *   天气  → status:'1' + lives[0]: { weather, temperature, winddirection,
     *           windpower, humidity, reporttime }
     *   报错判定：status !== '1' → 用 infocode 对照 ERR_MAP
     * ------------------------------------------------------------
     * 示例（伪代码，Node ≥18 自带 fetch）：
     *   async function rest(K, lng, lat) {
     *     const g = await (await fetch(`${CFG.rest.regeo}?key=${K}&location=${lng},${lat}`)).json();
     *     if (g.status !== '1') throw new Error(ERR_MAP[g.infocode] || g.info);
     *     const adcode = g.regeocode.addressComponent.adcode;
     *     const w = await (await fetch(`${CFG.rest.weather}?key=${K}&city=${adcode}&extensions=base`)).json();
     *     if (w.status !== '1') throw new Error(ERR_MAP[w.infocode] || w.info);
     *     return { location: g.regeocode, weather: w.lives[0] };
     *   }
     * ============================================================ */
    async restFull(key, lng, lat) {
      const g = await fetch(`${CFG.rest.regeo}?key=${key}&location=${lng},${lat}`).then(r => r.json());
      if (g.status !== '1') { const e = new Error(ERR_MAP[g.infocode] || g.info || 'REGEO_FAILED'); e.infocode = g.infocode; throw e; }
      const ac = g.regeocode.addressComponent || {};
      const w = await fetch(`${CFG.rest.weather}?key=${key}&city=${ac.adcode}&extensions=base`).then(r => r.json());
      if (w.status !== '1') { const e = new Error(ERR_MAP[w.infocode] || w.info || 'WEATHER_FAILED'); e.infocode = w.infocode; throw e; }
      const lv = w.lives[0];
      return {
        location: {
          lng, lat, address: g.regeocode.formattedAddress,
          city: ac.city || ac.province, adcode: ac.adcode, locateTime: this._ts(),
          source: 'client-report + regeo'
        },
        weather: {
          weather: lv.weather, temperature: Number(lv.temperature), humidity: Number(lv.humidity),
          windDirection: lv.winddirection, windPower: lv.windpower, reportTime: lv.reporttime
        }
      };
    }
  };

  AF.AMapSvc = AMapMod;
})();
