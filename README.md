# 武汉智慧文旅 · 景点客流与智能决策展示系统（前端仿真原型）

> 覆盖武汉六大著名景点的多源时空数据融合决策原型：**零依赖、离线可跑、双击即用**。
> 本地仿真引擎驱动客流推演与风险决策，可选接入高德真实地图与实时天气；不依赖 Node、构建工具、后端服务或大模型。

![zero-deps](https://img.shields.io/badge/依赖-0%20dependencies-brightgreen) ![pages](https://img.shields.io/badge/页面-9%20路由页-blue) ![spots](https://img.shields.io/badge/景点-6%20主题-orange) ![stack](https://img.shields.io/badge/技术栈-原生JS%20%2B%20手写SVG-lightgrey)

![武汉总览页：高德真实底图标注六大景点，右侧为景点列表与今日态势速览](./docs/screenshots/home.png)

*[武汉总览（首页）](./index.html#/home)：高德真实底图 + 六景点定位 marker，点击 marker 或列表即可切换景点；右侧为景点列表与当日态势速览。*

- **项目定位**：面向智慧文旅场景的**前端仿真原型 / 作品集项目**。用确定性仿真验证「数据融合 → 客流预测 → 风险分级 → 多智能体处置 → 效果评价」的决策闭环是否自洽，并接入高德 JS API 2.0 提供真实底图、定位与景点级实时天气；AI 顾问为离线规则引擎（可平滑替换为 LLM）。
- **一句话价值**：把「景区今天挤不挤、几点去、走哪条线、下雨怎么办」变成一块屏上的可交互答案。

---

## 核心功能

| 能力 | 说明 |
|---|---|
| 六景点自由切换 | 黄鹤楼 / 东湖 / 湖北省博物馆 / 户部巷 / 晴川阁 / 归元寺；切换后地图飞行定位、天气按行政区 adcode 重取、全站主题即时更换（单次同步切换实测约 26ms） |
| 六套主题视觉 | 每景点一套 CSS 变量主题 + SVG 纹理/印章水印/图标徽章（古风、生态、文博、市井、江景、禅意），信息层级清晰不堆砌 |
| 实时客流与风险 | 分区负载、舒适容量、四级风险分级（舒适/关注/预警/管控）、触顶倒计时、告警推送与多智能体处置动态 |
| 客流预测 | 前瞻 6 小时分区预测曲线、全园承载环、峰值时刻标注 |
| 出行分析 | 按**半小时粒度**给出天气、预计人流、风险等级与趋势；结合当前位置给出是否建议出行、建议出发时间与注意事项 |
| AI 顾问 | 七类意图问答（景点/天气/客流/风险/餐饮/行程/设施），所有数字取自实时状态不编造；问到其他景点时自动切换后作答 |
| 行程规划 | 四类人群画像（亲子/银发/青年/团队）+ 时变代价图 Dijkstra 生成避堵动线，支持一键重排 |
| 高德真实数据 | 武汉底图六景点 marker、浏览器定位、逆地理编码、景点级实况天气（5 分钟缓存）；无 Key/断网/拒定位时全链路降级为仿真并如实标注 |
| 运营与评价 | 运营大屏（场景注入演练）、效果评价页（MAPE / PICP / 峰值误差 / 拥堵时长 / 基尼系数 / 响应时延） |

## 快速开始

```bash
# 方式一：零安装，双击即用
直接打开 index.html（推荐 Chrome / Edge）

# 方式二：本地静态服务（推荐，避免 file:// 的权限差异）
python -m http.server 8899
# 浏览器访问 http://127.0.0.1:8899/index.html
```

可选 URL 参数：

- `?spotId=donghu` — 打开即定位到指定景点（id 见下表）
- `?ask=问题` — 打开后自动向 AI 顾问提问（如 `?ask=今天天气怎么样`）
- `?lng=114.3055&lat=30.5462` — 手动指定坐标（定位兜底）
- 页面直达：[武汉总览 `#/home`](./index.html#/home) · [景点详情 `#/spot`](./index.html#/spot) · [天气与客流 `#/query`](./index.html#/query) · [风险提示 `#/risk`](./index.html#/risk) · [出行规划 `#/trip`](./index.html#/trip) · [AI 顾问 `#/advisor`](./index.html#/advisor) · [运营大屏 `#/ops`](./index.html#/ops) · [效果评价 `#/eval`](./index.html#/eval) · [系统设计 `#/design`](./index.html#/design)

快捷键：`空格` 播放/暂停仿真，`→` 单步 +15 分钟。

> 💡 链接说明：以上均为仓库内相对链接（`./index.html#/...`），在本地静态服务、静态托管或本 README 预览中点击即可直达对应页面；部署到 GitHub Pages 后，把前缀替换为线上地址（如 `https://<your-username>.github.io/<your-repo>/index.html#/home`）即可对外分享。各页面的截图与说明见下方「使用流程 → 页面导览 / 界面预览」。

## 使用流程

**游客视角**：武汉总览（地图选点）→ 景点详情（介绍/项目/天气/风险）→ 出行规划（画像+动线+餐饮）→ AI 顾问（追问细节）→ 出行分析（半小时粒度决策）。
**运营视角**：运营大屏（态势+预测+决策台）→ 场景注入（暴雨/大巴/停运/事故/散场五类演练）→ 效果评价（预测对账与均衡性指标）。

### 页面导览

| 页面 | 直达入口 | 内容要点 |
|---|---|---|
| 武汉总览 | [打开 ▶](./index.html#/home) | 高德武汉底图 + 六景点定位（可点击切换）、景点列表、速览卡、门户天气条、风险 Top |
| 景点详情 | [打开 ▶](./index.html#/spot) | 当前景点 hero + 介绍 + 游玩项目、实时天气面板、风险、预测图、园内态势图、分区负载 |
| 天气与客流 | [打开 ▶](./index.html#/query) | 我的位置 / 我的位置天气 / 当前景点天气三列、逐小时天气条、全园承载环、分区预测曲线、负载榜 |
| 风险提示 | [打开 ▶](./index.html#/risk) | 园区态势图（热力）、分区风险分级卡、告警推送流、多智能体处置动态 |
| 出行规划 | [打开 ▶](./index.html#/trip) | 人群画像切换、推荐行程时间轴、重排（避堵省时）、餐饮排队实况、决策依据 |
| AI 顾问 | [打开 ▶](./index.html#/advisor) | 七类意图对话问答，答案带实时数据与页面跳转 |
| 运营大屏 | [打开 ▶](./index.html#/ops) | 承载、风险榜、态势图、预测、决策台、告警、场景注入 |
| 效果评价 | [打开 ▶](./index.html#/eval) | MAPE / PICP / 峰值误差 / 拥堵时长 / 基尼 / 人均在途 / 响应时延 |
| 系统设计 | [打开 ▶](./index.html#/design) | 架构、数据结构、接口、决策逻辑、边界条件、指标口径（同源 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)） |

> 景点详情可直达指定景点：在链接后加 `?spotId=...`，例如 [黄鹤楼](./index.html#/spot?spotId=huanghelou) · [东湖风景区](./index.html#/spot?spotId=donghu) · [湖北省博物馆](./index.html#/spot?spotId=hbsbwg) · [户部巷](./index.html#/spot?spotId=hubuxiang) · [晴川阁](./index.html#/spot?spotId=qingchuange) · [归元寺](./index.html#/spot?spotId=guiyuansi)。

### 界面预览

**游客视角**

| 天气与客流 | 风险提示 |
|:---:|:---:|
| [![天气与客流页：三列实况 + 逐小时天气条 + 承载环与预测曲线](./docs/screenshots/query.png)](./index.html#/query) | [![风险提示页：园区热度态势图 + 风险分级卡 + 告警推送流](./docs/screenshots/risk.png)](./index.html#/risk) |
| 我的位置 / 位置天气 / 当前景点天气三列实况，叠加逐小时天气条、全园承载环与分区预测曲线。 | 园区热度态势图、分区风险分级卡、告警推送流与多智能体处置动态。 |

| 出行规划 | AI 顾问 |
|:---:|:---:|
| [![出行规划页：画像切换 + 推荐行程时间轴 + 餐饮与决策依据](./docs/screenshots/trip.png)](./index.html#/trip) | [![AI 顾问页：带实时天气数据的问答与推荐问题列表](./docs/screenshots/advisor.png)](./index.html#/advisor) |
| 四类人群画像 + 推荐行程时间轴，支持一键重排并给出餐饮排队与决策依据。 | 七类意图对话问答：回答引用高德实时天气/客流数据，右侧「你可以这样问」与头像随当前景点更新。 |

**运营视角**

| 运营大屏 | 效果评价 |
|:---:|:---:|
| [![运营大屏页：承载/风险/态势/预测/决策台/告警](./docs/screenshots/ops.png)](./index.html#/ops) | [![效果评价页：MAPE/PICP/峰值误差等指标卡与口径表](./docs/screenshots/eval.png)](./index.html#/eval) |
| 承载与风险榜、实时态势图、6h 预测、多智能体决策台、告警推送与五类场景注入。 | 预测精度（MAPE、PICP、峰值误差）、决策效率与体验指标卡，附指标口径与目标表。 |

> 截图均来自真实运行页面（无头 Chromium、1440px 宽、默认 10:00 仿真时刻；高德地图/天气为截图当日实况），文件位于 [`docs/screenshots/`](./docs/screenshots/)。点击图片也可直达对应页面；如需更新截图，按上方入口打开页面整屏截取即可。
>
> 📌 **待补充截图（可选）**：① 运营大屏「场景注入」触发后的对比画面（暴雨 / 团队大巴 / 设施停运等）；② AI 顾问跨景点问答（如问「东湖现在人多吗」，自动切换景点后作答）；③ 核心页面的窄屏 / 移动端实际表现。建议分别命名为 `docs/screenshots/ops-inject.png`、`advisor-switch.png`、`mobile-<页面>.png` 并按上图例补入本文档。

## 架构与模块

```
浏览器（单页 · hash 路由九页）
├─ 数据层      js/spots.js        六景点标定（介绍/项目/问答/仿真拓扑/天气/道路/事件）
│              js/config.js       buildCfg(spotId) 动态构建当前景点配置（全局单例 AF.CFG）
├─ 引擎层      js/model.js        数据融合 + 流仿真 + 前瞻预测 + 风险识别 + 餐饮排队
│              js/agents.js       四类智能体 + 仲裁器 + 策略写回
│              js/router.js       时变代价图 / Dijkstra / 行程规划
│              js/metrics.js      MAPE、PICP、拥堵时长、基尼、响应时延
├─ 接入层      js/amap.js         高德 JS API 2.0：定位→逆地理→实况天气，景点级缓存与降级链
│              js/wuhanmap.js     武汉底图 marker / 无 Key 降级静态 SVG
├─ 视图层      js/ui.js           九页分页渲染（只刷可见页）+ 六主题 hero 装饰
│              js/charts.js       零依赖 SVG 图表；js/mapview.js 园内态势图；js/icons.js 图标库
├─ 交互层      js/advisor.js      AI 顾问：意图识别 → 状态取材 → 模板合成
│              js/trip.js         半小时粒度出行分析（真实时钟）
└─ 编排层      js/main.js         状态编排、景点切换（代际守卫+rAF 合并）、路由、时间轴、事件注入
```

**关键设计**：

- **单一数据源**：所有视图与顾问回答均从共享状态 `window.__S` 与 `AF.CFG` 取材，杜绝口径不一。
- **切换性能**：切换只做一遍「quiet reset → 重建 chrome/地图 → 渲染可见页」，隐藏页空闲帧补刷；`S.spotGen` 代际计数丢弃旧景点迟到回调；连点 rAF 合并。
- **主题系统**：`body[data-theme]` 驱动 CSS 变量，派生变量（含 `var()` 者）定义在 `body` 规则内以保证覆盖生效。
- **降级链**：定位→手动坐标→URL 参数；天气→景点 adcode→仿真；地图→静态 SVG。状态徽章如实标注数据来源，不编造。

![系统设计页：双引擎总体架构与 15 分钟决策闭环数据流](./docs/screenshots/design.png)

*[系统设计页](./index.html#/design)（[`#/design`](./index.html#/design)）：双引擎总体架构与 15 分钟决策闭环数据流；与 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) 同源，源码入口见 [`js/main.js`](./js/main.js)、[`js/ui.js`](./js/ui.js)、[`js/spots.js`](./js/spots.js)、[`js/model.js`](./js/model.js)、[`js/advisor.js`](./js/advisor.js)。*

> 🗺️ **全栈演进规划**：当前线上站点仍为纯前端静态原型；面向个人化场景的全栈升级方案（Vue 3 + Spring Boot 3 + MySQL 8 + Redis 7 + Agent「时空向导」）见 [`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md)（规划文档，尚未落地后端代码）。

## 六大景点与主题

| 景点 id | 名称 | 主题 | 风格要点 | 详情直达 |
|---|---|---|---|---|
| `huanghelou` | 黄鹤楼 | 古风 gufeng | 朱砂描金、楷体、飞檐鹤影 | [打开 ▶](./index.html#/spot?spotId=huanghelou) |
| `donghu` | 东湖风景区 | 生态 eco | 湖绿、水波荷影 | [打开 ▶](./index.html#/spot?spotId=donghu) |
| `hbsbwg` | 湖北省博物馆 | 文博 wenbo | 青铜绿、编钟纹饰 | [打开 ▶](./index.html#/spot?spotId=hbsbwg) |
| `hubuxiang` | 户部巷 | 市井 market | 辣椒红、灯笼幌子 | [打开 ▶](./index.html#/spot?spotId=hubuxiang) |
| `qingchuange` | 晴川阁 | 江景 river | 黛青+落日橙、大江帆影 | [打开 ▶](./index.html#/spot?spotId=qingchuange) |
| `guiyuansi` | 归元寺 | 禅意 chan | 赭黄暖褐、禅纹 | [打开 ▶](./index.html#/spot?spotId=guiyuansi) |

| 黄鹤楼 · 古风 gufeng | 东湖风景区 · 生态 eco |
|:---:|:---:|
| [![黄鹤楼景点详情页：古风主题（朱砂描金 + 飞檐鹤影装饰）](./docs/screenshots/spot-huanghelou.png)](./index.html#/spot?spotId=huanghelou) | [![东湖风景区景点详情页：生态主题（湖绿 + 水波荷影装饰）](./docs/screenshots/spot-donghu.png)](./index.html#/spot?spotId=donghu) |
| 朱砂描金、楷体、飞檐鹤影；游玩项目、实时天气、风险提示与半小时出行分析同一版式呈现。 | 湖绿、水波荷影；切换景点后地图飞行定位、天气按 adcode 重取、主题同步换肤。 |

## 部署 / 运行说明

- **静态托管即可**：GitHub Pages / Nginx / 对象存储静态网站均可，无任何构建步骤；将 `prototype/` 目录整体作为仓库根上传即得可访问站点。
- **发布到 GitHub Pages（约 3 步）**：① 在 GitHub 新建公开仓库（不要勾选初始化 README）；② 在本目录推送 `git remote add origin https://github.com/<用户名>/<仓库名>.git && git push -u origin main`；③ 仓库 `Settings → Pages → Build and deployment` 选 `Deploy from a branch`，分支 `main`、目录 `/ (root)` 保存，约 1 分钟后访问 `https://<用户名>.github.io/<仓库名>/`（若仓库名取 `<用户名>.github.io`，链接即 `https://<用户名>.github.io/`）。Hash 路由无需任何服务端 rewrite，`https://<用户名>.github.io/<仓库名>/#/spot?spotId=huanghelou` 可直接分享。部署后把文中相对链接前缀换成线上地址即可对外发布。
- **启用高德能力**：复制 [`js/amap-key.example.js`](./js/amap-key.example.js) 为 `js/amap-key.local.js` 并填入占位符对应的真实值，[`index.html`](./index.html) 会在 `localhost` / `127.0.0.1` / `file://` 下自动加载它。**公开部署（如 GitHub Pages）不会请求、也不包含该文件**，系统自动降级为仿真天气 + 静态 SVG 底图，无 404、无凭据泄露。线上确需高德实时数据时，推荐用 GitHub Actions Secrets 在部署时生成该文件并配合域名白名单；临时演示可用 `?amapkey=<你的Key>` 参数（会暴露在地址栏，仅限白名单 + 低配额 Key，用完即删）。
- **生产化建议（超出原型范围）**：将高德 Web 服务类 REST 调用移到后端代理以隐藏 Key；接入真实景区闸机/票务数据替换 [`js/spots.js`](./js/spots.js) 标定；把 [`js/advisor.js`](./js/advisor.js) 的 `answer()` 替换为 LLM 调用并以 `ctx()` 注入上下文。

## 安全注意事项（Key / 令牌 / 敏感数据保护）

本项目对第三方凭据遵循「**占位符入库、真值本地、白名单限源、泄露即换**」四原则：

1. **占位符入库**：仓库只包含 [`js/amap-key.example.js`](./js/amap-key.example.js)（值为 `YOUR_AMAP_JSAPI_KEY` / `YOUR_AMAP_SECURITY_CODE` 占位符）；真实值文件 `js/amap-key.local.js` 与 `*.local.js`、`.env*` 已列入 [`.gitignore`](./.gitignore)，**永不提交**。
2. **真值只存本地**：真实 Key 仅存在于开发者本机的 `amap-key.local.js`；不写入 URL 参数、localStorage、截图、聊天记录或任何文档。
3. **来源白名单**：在高德控制台为 Key 绑定 Referer 域名白名单（生产域名），并区分「Web端(JS API)」与「Web服务」两类 Key 的用途，最小化暴露面。
4. **泄露即轮换**：一旦 Key 出现在公开仓库、对话或截图中，立即在控制台重置；若历史提交曾包含真值，需清理历史（`git filter-repo`）或废弃仓库。
5. **前端凭据的固有边界**：浏览器端 JS API Key 本质上对使用者可见，因此仅授予地图渲染/天气等低敏能力；涉及配额、计费或写操作的接口一律走后端代理 + 服务端密钥 + 限流，前端不持有。
6. **无用户凭据**：原型不含登录、会话或用户数据，不采集、不存储任何个人身份信息；定位仅在用户授权后于浏览器本地使用。

## 已知边界

- 仿真数据为确定性生成，用于验证架构与决策闭环自洽，非真实景区数据；预测与被预测对象共享物理模型，MAPE 低于真实场景（原型约 1%，落地预期 8%~12%）。
- 无 Key 降级时的园内平面图为示意布局（归一化坐标）；有 Key 时底图与坐标来自高德（GCJ-02），符合地图合规要求。
- 当前版本为纯前端静态站，不含后端服务、数据库、登录与真实景区数据接入；[`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md) 为规划中的全栈升级方案，尚未开发实现。

## 目录速览

```
prototype/
├─ index.html               入口（门户 + 九页路由）
├─ assets/style.css         样式（六套主题变量 + 纹理/水印）
├─ js/                      17 个模块（见「架构与模块」）
├─ js/amap-key.example.js   Key 配置样例（占位符，可提交）
├─ docs/ARCHITECTURE.md     完整架构说明
├─ docs/多源时空_全栈升级方案.md  全栈升级方案（规划中：个人化场景 × 时空 Agent）
├─ docs/screenshots/        README 页面截图（10 张，覆盖 9 个页面，真实运行画面）
└─ .gitignore               忽略真实 Key 文件与环境变量
```

**相关文档与入口**：

- 入口页面：[`index.html`](./index.html)（打开后可访问全部 9 个路由页）
- 完整架构说明：[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) ｜ 页内同名文档：[系统设计页 `#/design`](./index.html#/design)
- 全栈升级方案（规划中）：[`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md)（定位与目标用户、系统架构、15 路由页面、16 后端模块 / 72 接口、32 表数据模型、关键流程、权限与 Agent 设计、M0–M5 落地计划）
- 截图目录：[`docs/screenshots/`](./docs/screenshots/)（home / spot-huanghelou / spot-donghu / query / risk / trip / advisor / ops / eval / design）
- 配置样例：[`js/amap-key.example.js`](./js/amap-key.example.js) ｜ 忽略规则：[`.gitignore`](./.gitignore)
- 样式入口：[`assets/style.css`](./assets/style.css) ｜ 核心脚本：[`js/main.js`](./js/main.js)
