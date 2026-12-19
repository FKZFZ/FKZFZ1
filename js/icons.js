/* ============================================================
 * icons.js — 线性 SVG 图标库（feather 风格，24×24，currentColor）
 * 全站统一图标语言，替代 emoji。
 *   AF.I(name, size)   -> SVG 字符串
 *   AF.Ico.hydrate()   -> 把页面上 [data-ic] 占位符填充为图标
 * ============================================================ */
window.AF = window.AF || {};

(function () {
  /* 每个图标为 24×24 viewBox 内的路径片段 */
  const P = {
    /* --- 天气 --- */
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.4M12 19.6V22M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2 12h2.4M19.6 12H22M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/>',
    cloudsun: '<circle cx="8.5" cy="7" r="3"/><path d="M8.5 1.5v1.2M3.6 3.6l.85.85M1.5 8.5h1.2M13.4 3.6l-.85.85"/><path d="M20.5 18.5a3.5 3.5 0 0 0-.33-6.98A5 5 0 0 0 10.6 11a3.75 3.75 0 0 0 .4 7.5z"/>',
    drizzle: '<path d="M20 16.6A4.5 4.5 0 0 0 17.5 8h-1.1A7 7 0 1 0 5 15.4"/><path d="M8 18v1.5M12 18v2.5M16 18v1.5"/>',
    rain: '<path d="M20 16.6A4.5 4.5 0 0 0 17.5 8h-1.1A7 7 0 1 0 5 15.4"/><path d="M8 17.5v3M12 17.5v4M16 17.5v3"/>',
    storm: '<path d="M20 16.6A4.5 4.5 0 0 0 17.5 8h-1.1A7 7 0 1 0 5 15.4"/><path d="M13 12l-3.5 5.5H13l-1.5 4.5"/>',
    fog: '<path d="M20 14.6A4.5 4.5 0 0 0 17.5 6h-1.1A7 7 0 1 0 5 13.4"/><path d="M6 17.5h12M8 21h8"/>',

    /* --- 功能 --- */
    home: '<path d="M3 9.5L12 2.5l9 7V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22v-9h6v9"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16.5 3.2a4 4 0 0 1 0 7.6"/>',
    ticket: '<path d="M4 8.5V6h16v2.5a2.2 2.2 0 0 0 0 4.4V18H4v-5.1a2.2 2.2 0 0 0 0-4.4z"/><path d="M12 6v2M12 11v2M12 16v2" stroke-dasharray="0.1 3"/>',
    utensils: '<path d="M18 8h1.5a3.5 3.5 0 0 1 0 7H18"/><path d="M3 8h15v8.5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M7 2.5v2.8M11 2.5v2.8M15 2.5v2.8"/>',
    alert: '<path d="M10.3 3.9L1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.2M12 17.2h.01"/>',
    compass: '<circle cx="12" cy="12" r="9.2"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    route: '<circle cx="6" cy="19" r="2.4"/><circle cx="18" cy="5" r="2.4"/><path d="M8.4 19h5.1a4 4 0 0 0 0-8H9.5a4 4 0 0 1 0-8h.9M15.6 5h-1"/>',
    message: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    monitor: '<rect x="2" y="3.5" width="20" height="13.5" rx="2"/><path d="M8.5 21h7M12 17v4"/>',
    chart: '<path d="M6 20v-6M12 20V4.5M18 20v-9.5"/>',
    doc: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h4.5"/>',

    /* --- 控件 --- */
    play: '<path d="M7 4.5l12 7.5-12 7.5z" fill="currentColor" stroke-linejoin="round"/>',
    pause: '<path d="M7.5 4.5h3.2v15H7.5zM13.3 4.5h3.2v15h-3.2z" fill="currentColor" stroke-linejoin="round"/>',
    refresh: '<path d="M21.5 5v5.5H16"/><path d="M2.5 19v-5.5H8"/><path d="M4.6 9.6A8 8 0 0 1 18.2 6.4L21.5 10.5M2.5 13.5l3.3 4.1a8 8 0 0 0 13.6-3.2"/>',
    send: '<path d="M21.5 2.5L10.8 13.2"/><path d="M21.5 2.5l-6.3 19-4.4-8.3-8.3-4.4z"/>',
    info: '<circle cx="12" cy="12" r="9.2"/><path d="M12 16.5V11.5M12 7.8h.01"/>',
    clock: '<circle cx="12" cy="12" r="9.2"/><path d="M12 6.5V12l3.8 2.2"/>',
    pin: '<path d="M20.5 10.2c0 6.3-8.5 12.3-8.5 12.3s-8.5-6-8.5-12.3a8.5 8.5 0 0 1 17 0z"/><circle cx="12" cy="10" r="3"/>',
    user: '<circle cx="12" cy="8" r="4.2"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    chevron: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',

    /* --- 景点特色（游玩项目标签用） --- */
    camera: '<path d="M3 8.5h3.2l1.6-2.4h8.4l1.6 2.4H21a1 1 0 0 1 1 1V18a1.6 1.6 0 0 1-1.6 1.6H3.6A1.6 1.6 0 0 1 2 18V9.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.6"/>',
    star: '<path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.7l6.1-.9z"/>',
    mountain: '<path d="M2.5 19.5l6.3-11 4 6.6 2.1-3.4 6.6 7.8z"/><circle cx="7.4" cy="5.6" r="1.9"/>',
    leaf: '<path d="M20 4C9.5 4.4 4.4 9.2 4.4 16.2c0 1.4.3 2.6.8 3.6"/><path d="M20 4c.6 9.6-3.6 14.4-11.2 14.8"/><path d="M12.6 11.4c-2 1.6-3.6 3.6-4.8 6"/>',
    music: '<path d="M9 18V6.2l10-2v11.4"/><circle cx="6.6" cy="18.2" r="2.6"/><circle cx="16.6" cy="15.6" r="2.4"/>',
    bike: '<circle cx="6" cy="17" r="3.4"/><circle cx="18" cy="17" r="3.4"/><path d="M9 17l3.6-7h3.2M14 7h2.6M8.6 10h5.2"/>',
    gift: '<rect x="3" y="8.5" width="18" height="4.5" rx="1"/><path d="M4.6 13v6.5a1 1 0 0 0 1 1h12.8a1 1 0 0 0 1-1V13M12 8.5v12"/><path d="M12 8.5S10.8 4 8.4 4a2.2 2.2 0 0 0 0 4.5M12 8.5s1.2-4.5 3.6-4.5a2.2 2.2 0 0 1 0 4.5"/>',
    waves: '<path d="M2 8.5q2.5-2.4 5 0t5 0 5 0 5 0"/><path d="M2 14q2.5-2.4 5 0t5 0 5 0 5 0"/><path d="M2 19.5q2.5-2.4 5 0t5 0 5 0 5 0"/>',
    landmark: '<path d="M3 9.5L12 4l9 5.5"/><path d="M5 9.5v8M9.7 9.5v8M14.3 9.5v8M19 9.5v8"/><path d="M3.5 20h17"/>',
    flower: '<circle cx="12" cy="12" r="2.4"/><path d="M12 9.6c0-2.6-1-4.1-2.6-4.1S6.8 7 9.4 9.6M12 14.4c0 2.6 1 4.1 2.6 4.1s2.6-2.5 0-5.1M9.6 12C7 12 5.5 11 5.5 9.4S8 6.8 9.6 9.4M14.4 12c2.6 0 4.1 1 4.1 2.6s-2.5 2.6-5.1 0"/>',
    bowl: '<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z"/><path d="M8 6.5c0-1.4-1-1.8-1-3M12 6c0-1.6-1-2-1-3.4M16 6.5c0-1.4-1-1.8-1-3"/>',
    bell: '<path d="M18 9a6 6 0 0 0-12 0c0 6-2 7-2 7h16s-2-1-2-7"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/>'
  };

  AF.I = function (name, size, cls) {
    const d = P[name];
    if (!d) return '';
    size = size || 16;
    return `<svg class="ic${cls ? ' ' + cls : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  };

  AF.Ico = {
    /* 扫描 [data-ic] 占位符并填充图标；data-s 指定尺寸 */
    hydrate(root) {
      (root || document).querySelectorAll('[data-ic]').forEach(el => {
        if (el.dataset.icoDone) return;
        el.dataset.icoDone = '1';
        el.insertAdjacentHTML('afterbegin', AF.I(el.dataset.ic, +(el.dataset.s || 16)));
      });
    }
  };
})();
