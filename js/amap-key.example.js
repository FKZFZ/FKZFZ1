/* ============================================================
 * amap-key.example.js — 高德 Key 配置样例（占位符版，可安全提交/分享）
 * ------------------------------------------------------------
 * 使用方法：
 *   1. 复制本文件为 js/amap-key.local.js（该文件已被 .gitignore 忽略）
 *   2. 将下面两个占位符替换为你在高德控制台创建的值：
 *        key            ← 「应用管理 → 我的应用」中「Web端(JS API)」平台的 Key
 *        securityJsCode ← 同一行的「安全密钥」（JS API 2.0 数字安全校验必填）
 *   3. 在 index.html 中引入 js/amap-key.local.js（位于 amap.js 之前），刷新页面
 *
 * 安全约定（务必遵守）：
 *   - 真实 Key 只允许存在于 amap-key.local.js，绝不提交到 git、绝不外传；
 *   - 不要把 Key 写进 URL 参数、localStorage、截图或聊天工具；
 *   - 在高德控制台为 Key 绑定 Referer 域名白名单，限制调用来源；
 *   - 一旦怀疑泄露（含粘贴到对话/截图/公开仓库），立即在控制台重置 Key。
 * ============================================================ */
window.AMAP_CONFIG = {
  key: 'YOUR_AMAP_JSAPI_KEY',                // 占位符：替换为 32 位 Key
  securityJsCode: 'YOUR_AMAP_SECURITY_CODE'  // 占位符：替换为安全密钥
};
