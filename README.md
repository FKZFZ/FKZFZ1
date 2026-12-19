# 武汉智慧文旅 · 景点客流与智能决策系统（前端原型 + Spring Boot / MySQL 后端）

> 覆盖武汉六大著名景点的多源时空数据融合决策系统：**前端零依赖、离线可跑、双击即用**；
> 另附可选的 **Spring Boot 3 + MySQL 8 后端（M1）**，落到真实注册登录、我的行程、足迹印章、景点关注与后端 Agent 草稿确认。
> 未启动后端时自动保持原有纯前端仿真，不依赖 Node / 构建工具也能完整运行；不调用大模型。

[![前端 0 dependencies](./docs/badges/frontend-deps.svg)](#快速开始) [![后端 Spring Boot 3 + MySQL 8](./docs/badges/backend.svg)](./backend/README.md) [![页面 10 路由页](./docs/badges/pages.svg)](#页面导览) [![景点 6 主题](./docs/badges/spots.svg)](#六大景点与主题) [![技术栈 原生JS + 手写SVG](./docs/badges/stack.svg)](#架构与模块)

![武汉总览页：高德真实底图标注六大景点，右侧为景点列表与今日态势速览](./docs/screenshots/home.png)

*[武汉总览（首页）](./index.html#/home)：高德真实底图 + 六景点定位 marker，点击 marker 或列表即可切换景点；右侧为景点列表与当日态势速览。*

- **项目定位**：面向智慧文旅场景的**前端仿真原型 + 可选全栈后端作品集项目**。用确定性仿真验证「数据融合 → 客流预测 → 风险分级 → 多智能体处置 → 效果评价」的决策闭环是否自洽，并接入高德 JS API 2.0 提供真实底图、定位与景点级实时天气；AI 顾问未登录时为离线规则引擎（可平滑替换为 LLM）。
- **全栈实现（可选）**：`backend/` 用 **Java 21 + Spring Boot 3.3 + MyBatis-Plus + MySQL 8 + JWT** 落地升级方案 M1 子集——**10 张表 / 18 个接口**：注册登录、我的行程、足迹印章、景点关注、顾问会话与「草稿确认后才写库」的行程草稿；前端在 `#/me` 个人中心与行程/景点/顾问页自动接入，后端不可达时完整回退本地仿真。
- **一句话价值**：把「景区今天挤不挤、几点去、走哪条线、下雨怎么办」变成一块屏上的可交互答案，并让「我的行程 / 足迹印章 / 顾问草稿」真正落进数据库。

---

## 核心功能

| 能力 | 说明 |
|---|---|
| 六景点自由切换 | 黄鹤楼 / 东湖 / 湖北省博物馆 / 户部巷 / 晴川阁 / 归元寺；切换后地图飞行定位、天气按行政区 adcode 重取、全站主题即时更换（单次同步切换实测约 26ms） |
| 六套主题视觉 | 每景点一套 CSS 变量主题 + SVG 纹理/印章水印/图标徽章（古风、生态、文博、市井、江景、禅意），信息层级清晰不堆砌 |
| 实时客流与风险 | 分区负载、舒适容量、四级风险分级（舒适/关注/预警/管控）、触顶倒计时、告警推送与多智能体处置动态 |
| 客流预测 | 前瞻 6 小时分区预测曲线、全园承载环、峰值时刻标注 |
| 出行分析 | 按**半小时粒度**给出天气、预计人流、风险等级与趋势；结合当前位置给出是否建议出行、建议出发时间与注意事项 |
| AI 顾问 | 七类意图问答（景点/天气/客流/风险/餐饮/行程/设施），所有数字取自实时状态不编造；问到其他景点时自动切换后作答。**登录且后端在线时改走后端 Agent**：读取 MySQL 快照与个人数据作答，行程只产出 `ai_draft(PENDING)` 草稿，用户确认后才写入行程 |
| 个人中心（全栈） | `#/me`：注册 / 登录（BCrypt + JWT）、我的行程列表与删除、六景点足迹印章打卡、景点关注阈值；数据落 MySQL，与前端本地仿真互不影响 |
| 行程规划 | 四类人群画像（亲子/银发/青年/团队）+ 时变代价图 Dijkstra 生成避堵动线，支持一键重排；登录后「保存到我的行程」写入 `user_trip` / `trip_item` |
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

**方式三：启用全栈后端（可选，不启动则自动保持纯前端仿真）**

前置：JDK 21、Maven 3.9+、MySQL 8；数据库密码与 `JWT_SECRET` 只通过环境变量传入，**不要写进任何文件**。

```bash
# 1) 初始化库表与种子数据（在仓库根目录执行；-p 会提示输入你的本机 MySQL 密码）
mysql -h 127.0.0.1 -P 3306 -u root -p < backend/db/schema.sql
mysql -h 127.0.0.1 -P 3306 -u root -p wuhan_tourism < backend/db/seed.sql

# 2) 启动后端（默认 8080；环境变量可覆盖 DB_HOST/DB_PORT/DB_USERNAME/DB_PASSWORD/JWT_SECRET 等）
cd backend
mvn spring-boot:run

# 3) 另开终端启动前端静态服务（方式二），打开 http://127.0.0.1:8899/index.html#/me 注册 / 登录
```

接口清单、表结构、环境变量与安全说明详见 [`backend/README.md`](./backend/README.md)；后端启动后可运行 `node backend/scripts/api-smoke.mjs` 做 39 项接口冒烟（注册/登录/越权隔离/行程/足迹/关注/顾问草稿/幂等/CORS）。

可选 URL 参数：

- `?spotId=donghu` — 打开即定位到指定景点（id 见下表）
- `?ask=问题` — 打开后自动向 AI 顾问提问（如 `?ask=今天天气怎么样`）
- `?lng=114.3055&lat=30.5462` — 手动指定坐标（定位兜底）
- `?api=http://127.0.0.1:8080` — 指定后端地址（默认仅本机自动指向 `127.0.0.1:8080`；参数会保存到 localStorage，传空值可清除已保存地址）
- 页面直达：[武汉总览 `#/home`](./index.html#/home) · [景点详情 `#/spot`](./index.html#/spot) · [天气与客流 `#/query`](./index.html#/query) · [风险提示 `#/risk`](./index.html#/risk) · [出行规划 `#/trip`](./index.html#/trip) · [AI 顾问 `#/advisor`](./index.html#/advisor) · [运营大屏 `#/ops`](./index.html#/ops) · [效果评价 `#/eval`](./index.html#/eval) · [系统设计 `#/design`](./index.html#/design) · [个人中心 `#/me`](./index.html#/me)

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
| 个人中心 | [打开 ▶](./index.html#/me) | 后端连通检测、注册/登录、我的行程、六景点足迹印章、景点关注；未连后端时给出启动说明 |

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

**全栈联动（可选后端，启动 `backend/` 并登录后）**

| 个人中心（MySQL 落库） | 后端 Agent 与待确认草稿 |
|:---:|:---:|
| [![个人中心页：账号栏、我的行程、六景点足迹印章与景点关注](./docs/screenshots/me.png)](./index.html#/me) | [![AI 顾问后端模式：回答标注后端 Agent，行程只生成 PENDING 草稿等待确认](./docs/screenshots/advisor-backend.png)](./index.html#/advisor) |
| 顶栏显示用户名与后端已连通；行程来自 `user_trip`，足迹印章 6 枚来自 `user_footprint`，关注阈值来自 `user_subscription`。 | 登录后顾问改走 Spring Boot：回答读取 MySQL 快照与个人数据；写操作仅生成 `ai_draft(PENDING)`，点「确认保存到我的行程」后才事务落库。 |

> 截图均来自真实运行页面（无头 Chromium、1440px 宽、默认 10:00 仿真时刻；高德地图/天气为截图当日实况）；
> 业务页截图在纯前端/降级环境拍摄，个人中心与后端 Agent 截图在本地启动 Spring Boot + MySQL 8 后拍摄。文件位于 [`docs/screenshots/`](./docs/screenshots/)。点击图片也可直达对应页面；如需更新截图，按上方入口打开页面整屏截取即可。
>
> 📌 **待补充截图（可选）**：① 运营大屏「场景注入」触发后的对比画面（暴雨 / 团队大巴 / 设施停运等）；② AI 顾问跨景点问答（如问「东湖现在人多吗」，自动切换景点后作答）；③ 核心页面的窄屏 / 移动端实际表现。建议分别命名为 `docs/screenshots/ops-inject.png`、`advisor-switch.png`、`mobile-<页面>.png` 并按上图例补入本文档。

## 架构与模块

```
浏览器（单页 · hash 路由十页：9 页仿真 + 个人中心）
├─ 数据层      js/spots.js        六景点标定（介绍/项目/问答/仿真拓扑/天气/道路/事件）
│              js/config.js       buildCfg(spotId) 动态构建当前景点配置（全局单例 AF.CFG）
├─ 引擎层      js/model.js        数据融合 + 流仿真 + 前瞻预测 + 风险识别 + 餐饮排队
│              js/agents.js       四类智能体 + 仲裁器 + 策略写回
│              js/router.js       时变代价图 / Dijkstra / 行程规划
│              js/metrics.js      MAPE、PICP、拥堵时长、基尼、响应时延
├─ 接入层      js/amap.js         高德 JS API 2.0：定位→逆地理→实况天气，景点级缓存与降级链
│              js/wuhanmap.js     武汉底图 marker / 无 Key 降级静态 SVG
│              js/api.js          可选后端客户端（Bearer JWT、超时 / 401 处理、不可达自动离线）
├─ 视图层      js/ui.js           分页渲染（只刷可见页）+ 六主题 hero 装饰
│              js/charts.js       零依赖 SVG 图表；js/mapview.js 园内态势图；js/icons.js 图标库
│              js/account.js      个人中心（登录/行程/印章/关注）、保存行程、打卡、草稿卡片
├─ 交互层      js/advisor.js      AI 顾问（本地规则）：意图识别 → 状态取材 → 模板合成
│              js/trip.js         半小时粒度出行分析（真实时钟）
└─ 编排层      js/main.js         状态编排、景点切换（代际守卫+rAF 合并）、路由、时间轴、事件注入
              │  HTTP / JSON（仅在登录且后端可达时；失败自动回退本地仿真）
              ▼
Spring Boot 3 后端 backend/（Java 21 · Spring Web · MyBatis-Plus）
├─ 认证        JWT HS256（默认 2h）+ BCrypt；注册 / 登录 / me；拦截器写入 UserContext
├─ 个人域      行程（user_trip + trip_item）、足迹（user_footprint）、关注（user_subscription），全部按 user_id 归属校验
├─ 顾问        /api/advisor/chat 规则意图 → 读 spot_snapshot 与个人数据；写操作只产 ai_draft(PENDING)
└─ 存储        MySQL 8 · 10 张表：app_user / spot / spot_snapshot / user_trip / trip_item /
              user_footprint / user_subscription / ai_conversation / ai_message / ai_draft
```

**关键设计**：

- **单一数据源**：所有视图与本地顾问回答均从共享状态 `window.__S` 与 `AF.CFG` 取材，杜绝口径不一。
- **切换性能**：切换只做一遍「quiet reset → 重建 chrome/地图 → 渲染可见页」，隐藏页空闲帧补刷；`S.spotGen` 代际计数丢弃旧景点迟到回调；连点 rAF 合并。
- **主题系统**：`body[data-theme]` 驱动 CSS 变量，派生变量（含 `var()` 者）定义在 `body` 规则内以保证覆盖生效。
- **降级链**：定位→手动坐标→URL 参数；天气→景点 adcode→仿真；地图→静态 SVG；**后端→本地仿真**。状态徽章如实标注数据来源，不编造。
- **草稿确认写库**：AI 行程先生成 `ai_draft(PENDING)`；用户点「确认保存到我的行程」后，后端在事务内写 `user_trip` + `trip_item` 并条件更新 `PENDING → CONFIRMED`（影响行数为 0 则回滚），重复确认幂等返回同一行程；取消 / 越权均受状态机与归属校验约束。
- **前后端解耦**：前端静态站可独立运行；`js/api.js` 仅在 `/api/health` 可达时启用，任意请求失败或 401 会自动回退本地规则引擎 / 清除会话，不阻塞任何演示页。

![系统设计页：双引擎总体架构与 15 分钟决策闭环数据流](./docs/screenshots/design.png)

*[系统设计页](./index.html#/design)（[`#/design`](./index.html#/design)）：双引擎总体架构与 15 分钟决策闭环数据流；与 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) 同源，源码入口见 [`js/main.js`](./js/main.js)、[`js/ui.js`](./js/ui.js)、[`js/spots.js`](./js/spots.js)、[`js/model.js`](./js/model.js)、[`js/advisor.js`](./js/advisor.js)。*

> 🗺️ **前后端边界**：线上 GitHub Pages 只托管前端静态站（不连后端时自动离线降级）；仓库 [`backend/`](./backend/README.md) 已落地升级方案 M1 后端子集（Spring Boot 3 + MySQL 8，**10 表 / 18 接口**）。面向完整个人化场景的 15 路由 / 16 模块 / 72 接口 / 32 表蓝图见 [`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md)（其余模块仍在规划中）。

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
- **后端部署（可选）**：`backend/` 是普通 Spring Boot 应用，可打成 jar 部署到任何支持 Java 21 的服务器 / 容器（需自备 MySQL 8）；在 `index.html` 地址后加 `?api=https://<你的后端域名>` 即可让前端接入。**GitHub Pages 不能运行后端**，所以线上站点默认保持纯前端离线降级；后端部署时请配置 `CORS_ORIGIN_PATTERNS` 只放行你的前端域名，并按 [`backend/README.md`](./backend/README.md) 设置 `JWT_SECRET`、最小权限数据库账号与 HTTPS。
- **生产化建议（超出原型范围）**：将高德 Web 服务类 REST 调用移到后端代理以隐藏 Key；接入真实景区闸机/票务数据替换 [`js/spots.js`](./js/spots.js) 标定与 `spot_snapshot` 种子；把 [`js/advisor.js`](./js/advisor.js) / `backend` 的规则顾问替换为 LLM 调用并以受控工具注入上下文。

## 安全注意事项（Key / 令牌 / 敏感数据保护）

本项目对第三方凭据遵循「**占位符入库、真值本地、白名单限源、泄露即换**」四原则：

1. **占位符入库**：仓库只包含 [`js/amap-key.example.js`](./js/amap-key.example.js)（值为 `YOUR_AMAP_JSAPI_KEY` / `YOUR_AMAP_SECURITY_CODE` 占位符）；真实值文件 `js/amap-key.local.js` 与 `*.local.js`、`.env*` 已列入 [`.gitignore`](./.gitignore)，**永不提交**。
2. **真值只存本地**：真实 Key 仅存在于开发者本机的 `amap-key.local.js`；不写入 URL 参数、localStorage、截图、聊天记录或任何文档。
3. **来源白名单**：在高德控制台为 Key 绑定 Referer 域名白名单（生产域名），并区分「Web端(JS API)」与「Web服务」两类 Key 的用途，最小化暴露面。
4. **泄露即轮换**：一旦 Key 出现在公开仓库、对话或截图中，立即在控制台重置；若历史提交曾包含真值，需清理历史（`git filter-repo`）或废弃仓库。
5. **前端凭据的固有边界**：浏览器端 JS API Key 本质上对使用者可见，因此仅授予地图渲染/天气等低敏能力；涉及配额、计费或写操作的接口一律走后端代理 + 服务端密钥 + 限流，前端不持有。
6. **账号与令牌安全**：密码使用 BCrypt 哈希入库；登录签发 HS256 JWT（默认 2 小时有效），通过 `Authorization: Bearer` 传递，不写入 URL/日志。数据库密码与 `JWT_SECRET` 只从环境变量读取，仓库内 `application.yml` 仅含本机开发占位值；`.gitignore` 已忽略 `backend/target/`、`*.log` 与环境文件。生产部署必须替换 `JWT_SECRET`、启用 HTTPS，并补齐登录限流与 Refresh Token / 注销机制。
7. **最小权限与归属校验**：个人域接口全部按 `user_id` 校验归属，越权访问统一返回 404 不泄露资源是否存在；建议为后端创建仅限 `wuhan_tourism` 库的最小权限 MySQL 账号，不要使用 root。CORS 白名单默认只放行本机来源与 `https://fkzfz.github.io`，其他来源预检返回 403，生产按实际域名收紧 `CORS_ORIGIN_PATTERNS`。
8. **写操作需确认**：AI 顾问的写操作只生成 `ai_draft(PENDING)` 草稿，必须由用户点击确认后才在事务内写入 `user_trip` / `trip_item`（条件更新状态防重复落库）；快照数据明确标注为「演示种子数据，非实时」，不冒充实时数据。当前个人数据仅保存用户名 / 昵称、行程、足迹、关注与会话消息；定位仍只在用户授权后于浏览器本地使用。

## 已知边界

- 仿真数据为确定性生成，用于验证架构与决策闭环自洽，非真实景区数据；预测与被预测对象共享物理模型，MAPE 低于真实场景（原型约 1%，落地预期 8%~12%）。
- 无 Key 降级时的园内平面图为示意布局（归一化坐标）；有 Key 时底图与坐标来自高德（GCJ-02），符合地图合规要求。
- 原有九页演示仍为纯前端确定性仿真（含未登录时的 AI 顾问本地规则版）；[`backend/`](./backend/README.md) 为可选 M1 全栈实现（10 表 / 18 接口）：`spot_snapshot` 为演示种子数据而非实时闸机/天气接入，后端顾问是关键词规则引擎而非大模型；餐饮排队、运营场景注入、多智能体决策等仍只在浏览器本地仿真，未入库。
- 后端尚未实现 Refresh Token / 注销黑名单、登录限流、OPERATOR / ADMIN 细粒度授权、Flyway 迁移、Docker 编排与自动化单元测试（当前为接口冒烟脚本 + 无头浏览器验证）；GitHub Pages 只能托管前端静态站，线上访问 `#/me` 会显示后端未连接与启动说明。完整目标见 [`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md)。

## 目录速览

```
prototype/
├─ index.html               入口（门户 + 十页路由）
├─ assets/style.css         样式（六套主题变量 + 纹理/水印 + 个人中心）
├─ js/                      18 个模块（原 17 个 + api.js / account.js，见「架构与模块」）
├─ js/amap-key.example.js   Key 配置样例（占位符，可提交）
├─ backend/                 Spring Boot 3 + MySQL 8 后端（10 表 / 18 接口，见 backend/README.md）
│  ├─ db/schema.sql · seed.sql
│  ├─ scripts/api-smoke.mjs 接口冒烟脚本（39 项断言）
│  └─ src/main/java/...     认证 / 景点 / 行程 / 足迹 / 关注 / AI 顾问 / 健康检查
├─ docs/ARCHITECTURE.md     完整架构说明
├─ docs/多源时空_全栈升级方案.md  全栈升级方案（15 路由 / 32 表蓝图；M1 子集已落地）
├─ docs/screenshots/        README 页面截图（12 张，覆盖 10 个页面，真实运行画面）
├─ docs/badges/             README 顶部徽章（本地 SVG，离线可渲染；点击跳转对应文档/章节）
├─ .gitattributes           GitHub Linguist 语言归属声明（Java / SQL）
└─ .gitignore               忽略真实 Key 文件、环境变量与后端构建产物
```

**相关文档与入口**：

- 入口页面：[`index.html`](./index.html)（打开后可访问全部 10 个路由页）
- 后端说明：[`backend/README.md`](./backend/README.md)（接口清单、10 张表、环境变量、权限与草稿状态机、已知边界）｜ 接口冒烟：[`backend/scripts/api-smoke.mjs`](./backend/scripts/api-smoke.mjs)
- 完整架构说明：[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) ｜ 页内同名文档：[系统设计页 `#/design`](./index.html#/design)
- 全栈升级方案：[`docs/多源时空_全栈升级方案.md`](./docs/多源时空_全栈升级方案.md)（定位与目标用户、系统架构、15 路由页面、16 后端模块 / 72 接口、32 表数据模型、关键流程、权限与 Agent 设计、M0–M5 落地计划；M1 子集已在 `backend/` 落地）
- 截图目录：[`docs/screenshots/`](./docs/screenshots/)（home / spot-huanghelou / spot-donghu / query / risk / trip / advisor / advisor-backend / me / ops / eval / design）
- 配置样例：[`js/amap-key.example.js`](./js/amap-key.example.js) ｜ 忽略规则：[`.gitignore`](./.gitignore)
- 样式入口：[`assets/style.css`](./assets/style.css) ｜ 核心脚本：[`js/main.js`](./js/main.js) ｜ 后端客户端：[`js/api.js`](./js/api.js)、[`js/account.js`](./js/account.js)
