# 武汉智慧文旅 · 后端服务（Spring Boot 3 + MySQL 8）

本目录是「武汉智慧文旅 · 客流与智能决策系统」的可选后端，落地了
[`docs/多源时空_全栈升级方案.md`](../docs/多源时空_全栈升级方案.md) 中的 **M1 后端子集**：
真实账号（JWT）、我的行程、足迹印章、景点关注，以及读取数据库作答、写操作只产出待确认草稿的 AI 顾问。
前端静态站（`index.html` + `js/`）**不依赖本服务**：后端未启动时自动保持原有纯前端仿真；连通后
个人中心、出行规划保存、景点打卡、AI 顾问自动切换为真实接口 + MySQL 持久化。

> 范围说明：升级方案规划 15 路由 / 16 后端模块 / 72 接口 / 32 张表；当前仓库实现的是 M1 的
> **10 张表 / 18 个接口**，其余模块（运营注入、真实闸机/票务接入、LLM 工具调用、Refresh Token 等）仍在规划中，未宣称完成。

---

## 技术栈与目录

| 项 | 选型 |
|---|---|
| 语言 / 运行时 | Java 21 |
| 框架 | Spring Boot 3.3.5（Spring Web、Validation、JDBC） |
| 数据访问 | MyBatis-Plus 3.5.9 |
| 数据库 | MySQL 8.0（utf8mb4） |
| 认证 | JWT HS256（jjwt 0.12.5）+ BCrypt（spring-security-crypto） |
| 构建 | Maven（本机未装 Maven 时可用 `~/.m2/wrapper` 里的 Maven 或安装 Maven 3.9+） |

```
backend/
├─ pom.xml
├─ db/
│  ├─ schema.sql            10 张表（含索引、外键、注释）
│  └─ seed.sql              六景点档案 + 态势快照种子（幂等，可重复执行）
├─ scripts/
│  └─ api-smoke.mjs         接口冒烟脚本（Node 18+，39 项断言）
└─ src/main/java/com/fkzfz/wuhan/
   ├─ WuhanTourismApplication.java
   ├─ common/               ApiResponse / BizException / 全局异常 / JwtService / 鉴权拦截器 / CORS
   ├─ auth/                 注册、登录、me（User / UserMapper / AuthService / AuthController）
   ├─ spot/                 景点与态势快照查询（SpotService / SpotController）
   ├─ trip/                 我的行程 CRUD（user_trip + trip_item）
   ├─ footprint/            足迹打卡与印章（user_footprint）
   ├─ subscription/         景点关注阈值（user_subscription）
   ├─ advisor/              AI 顾问：会话 / 消息 / 草稿 + 规则意图（ai_*）
   └─ health/               /api/health（数据库连通性）
```

---

## 快速开始

前置：MySQL 8 已启动；JDK 21；Maven 3.9+。**以下命令中的 `-p` 会提示输入你的 MySQL 密码，不要把真实密码写进任何提交文件。**

### 1. 初始化数据库

```bash
# 在仓库根目录（prototype/）执行
mysql -h 127.0.0.1 -P 3306 -u root -p < backend/db/schema.sql
mysql -h 127.0.0.1 -P 3306 -u root -p wuhan_tourism < backend/db/seed.sql
```

- `schema.sql`：创建库 `wuhan_tourism` 与 10 张表（`CREATE TABLE IF NOT EXISTS`，可重复执行）。
- `seed.sql`：将 `js/spots.js` 的六景点档案写入 `spot`，并写入六条演示态势快照（幂等）。
- 建议生产环境创建最小权限账号（仅 `wuhan_tourism` 库的 CRUD 权限），不要使用 root。

### 2. 配置环境变量

后端不保存任何真实凭据，全部通过环境变量覆盖（见 `src/main/resources/application.yml`）：

| 变量 | 默认值（仅本机开发） | 说明 |
|---|---|---|
| `DB_HOST` | `127.0.0.1` | MySQL 地址 |
| `DB_PORT` | `3306` | MySQL 端口 |
| `DB_NAME` | `wuhan_tourism` | 库名 |
| `DB_USERNAME` | `root` | 数据库账号（建议自建最小权限账号） |
| `DB_PASSWORD` | 空 | 数据库密码（**只通过环境变量传入**） |
| `SERVER_PORT` | `8080` | 后端端口 |
| `JWT_SECRET` | 本地开发占位串（≥32 字节） | **公开/生产部署必须换成随机串**（`openssl rand -base64 48`），否则可被伪造令牌 |
| `JWT_TTL_MINUTES` | `120` | 访问令牌有效期（分钟） |
| `CORS_ORIGIN_PATTERNS` | `http://localhost:*`, `http://127.0.0.1:*`, `https://fkzfz.github.io`, `null` | 允许的前端来源（逗号分隔，支持通配） |

示例（PowerShell）：

```powershell
$env:DB_PORT="3306"; $env:DB_USERNAME="root"; $env:DB_PASSWORD="你的本机MySQL密码"; $env:JWT_SECRET="请替换为至少32字节的随机字符串"
cd backend
mvn spring-boot:run
```

示例（Git Bash）：

```bash
cd backend
DB_PORT=3306 DB_USERNAME=root DB_PASSWORD='你的本机MySQL密码' JWT_SECRET='请替换为至少32字节的随机字符串' mvn spring-boot:run
```

### 3. 启动前端并联调

```bash
# 在仓库根目录（prototype/）另开一个终端
python -m http.server 8899
# 浏览器打开：http://127.0.0.1:8899/index.html#/me
```

- 本机（`localhost` / `127.0.0.1` / `file://`）打开时，前端默认请求 `http://127.0.0.1:8080`；
- 后端在其他地址时，在页面 URL 上加 `?api=http://127.0.0.1:8080`（会记在 localStorage，可再用 `?api=` 清空）；
- 顶栏右上角显示「登录 / 注册」且圆点为绿色 = 后端已连通；显示「后端未连接」= 正在离线降级；
- 在 `#/me` 注册/登录后：出行规划页出现可用的「保存到我的行程」、景点页「到此打卡」、AI 顾问输入框旁显示「后端 Agent」。

### 4. 构建与测试

```bash
cd backend
mvn -DskipTests package          # 产物 target/wuhan-tourism-backend-0.1.0.jar
java -jar target/wuhan-tourism-backend-0.1.0.jar

# 后端启动后，在仓库根目录执行接口冒烟（注册/登录/权限隔离/行程/足迹/关注/顾问草稿/并发与幂等/CORS）
node backend/scripts/api-smoke.mjs
```

---

## 接口清单（18 个）

统一响应：`{ "code": 0, "message": "ok", "data": ... }`；失败时 HTTP 状态同步为 400 / 401 / 404 / 409 / 500，`code` 为对应错误码，`message` 为可直接展示的中文提示。
需要登录的接口请带 `Authorization: Bearer <token>`。

| 模块 | 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|---|
| 健康 | GET | `/api/health` | 公开 | 服务与数据库连通性（`SELECT 1`） |
| 认证 | POST | `/api/auth/register` | 公开 | 注册（用户名 3-20 位字母数字下划线，密码 6-32 位；BCrypt 入库），返回 JWT + 用户 |
| 认证 | POST | `/api/auth/login` | 公开 | 登录，失败统一 401「用户名或密码错误」（不区分账号是否存在） |
| 认证 | GET | `/api/auth/me` | 登录 | 当前用户信息 |
| 景点 | GET | `/api/spots` | 公开 | 六景点列表（含最新态势快照） |
| 景点 | GET | `/api/spots/{spotId}` | 公开 | 单个景点详情 + 最新快照（不存在 404） |
| 行程 | GET | `/api/trips` | 登录 | 我的行程（含点位，倒序） |
| 行程 | POST | `/api/trips` | 登录 | 新建行程（1-20 个点位，`arriveTime` 为 HH:mm），写入 `user_trip` + `trip_item` |
| 行程 | GET | `/api/trips/{id}` | 登录 | 行程详情（仅本人，否则 404） |
| 行程 | DELETE | `/api/trips/{id}` | 登录 | 软删除（`deleted=1`），仅本人 |
| 足迹 | GET | `/api/footprints` | 登录 | 六景点印章墙（已点亮 / 未点亮 + 汇总） |
| 足迹 | POST | `/api/footprints` | 登录 | 打卡（同一用户同一景点幂等；`existed=true` 表示已打过卡） |
| 关注 | GET | `/api/subscriptions` | 登录 | 我的景点关注列表 |
| 关注 | POST | `/api/subscriptions` | 登录 | 新增/更新关注（阈值 10-100，按 user+spot 唯一 upsert） |
| 关注 | DELETE | `/api/subscriptions/{id}` | 登录 | 取消关注（仅本人） |
| 顾问 | POST | `/api/advisor/chat` | 登录 | `{message, spotId?, conversationId?}` → `{conversationId, reply, intent, draft?}`；写操作只生成 `ai_draft(PENDING)` |
| 顾问 | POST | `/api/advisor/drafts/{id}/confirm` | 登录 | 确认草稿：事务内创建 `user_trip` + `trip_item`，草稿变 `CONFIRMED`（重复确认幂等返回同一行程） |
| 顾问 | POST | `/api/advisor/drafts/{id}/cancel` | 登录 | 取消草稿（`PENDING → CANCELLED`；已确认草稿返回 409） |

> 接口数量说明：路径级别 18 个；顾问确认/取消各 1，均已计入。

---

## 数据库设计（10 张表）

DDL 见 [`db/schema.sql`](./db/schema.sql)，与升级方案 32 表规划的对应关系如下（均为 M1 子集）：

| 表 | 作用 | 关键约束 / 索引 |
|---|---|---|
| `app_user` | 用户账号 | `UNIQUE(username)`；只存 `password_hash`（BCrypt），不存明文 |
| `spot` | 六景点档案（来自 `js/spots.js`） | PK `spot_id`；`highlights_json` 保留游玩项目结构 |
| `spot_snapshot` | 15 分钟粒度态势快照（天气 / 在园 / 承载 / 风险 / 预测峰值） | `UNIQUE(spot_id, tick_time)`；`idx_snapshot_spot(spot_id, tick_time DESC)` |
| `user_trip` | 用户行程 | `idx_trip_user(user_id, created_at)`；`source` 区分 `MANUAL` / `AI_DRAFT`；软删除 `deleted` |
| `trip_item` | 行程点位 | `idx_item_trip(trip_id, seq)`；外键 `ON DELETE CASCADE` |
| `user_footprint` | 足迹印章 | `UNIQUE(user_id, spot_id)` 保证每人每景点一枚印章 |
| `user_subscription` | 景点关注阈值 | `UNIQUE(user_id, spot_id)`，重复关注走更新（upsert） |
| `ai_conversation` | 顾问会话 | `idx_conv_user(user_id, updated_at)` |
| `ai_message` | 会话消息（user / assistant / tool + intent） | `idx_msg_conv(conversation_id, id)`，用于审计与后续评测集积累 |
| `ai_draft` | 待确认草稿 | `status PENDING / CONFIRMED / CANCELLED`；`result_trip_id` 指向确认后生成的行程 |

设计要点：

- **时空键统一**：景点相关记录都带 `spot_id`；快照使用 `(spot_id, tick_time)`，为后续 15 分钟 tick 的真实接入留位。
- **单一事实源**：草稿确认前不写 `user_trip`；确认时在事务里同时写主表、明细表并条件更新草稿状态；条件更新影响行数为 0 则回滚，防止并发双击重复入库。
- **归属隔离**：所有个人域查询/修改都带 `user_id = 当前登录用户`，越权访问统一返回 404（不泄露资源是否存在）。
- **不编造数据来源**：快照在响应中明确标注「演示种子数据，非实时」；`spot_snapshot` 可被后续真实接入任务替换，接口口径不变。

---

## 权限、安全与状态机

- **认证**：注册/登录返回 JWT（HS256，默认 2 小时）；拦截器校验 `Authorization: Bearer` 并写入 `UserContext`；未登录/过期返回 401。密码使用 BCrypt，登录失败不区分「账号不存在」与「密码错误」。
- **授权**：当前所有个人数据按 `user_id` 归属校验；`app_user.role` 预留 `USER / OPERATOR / ADMIN`，但 OPERATOR/ADMIN 细粒度授权尚未实现（后续阶段）。
- **草稿状态机**：`PENDING → CONFIRMED`（确认落库）或 `PENDING → CANCELLED`；重复确认幂等返回同一行程，已取消草稿不可确认，已确认草稿不可取消；跨用户操作返回 404。
- **CORS**：默认只允许本机 `localhost / 127.0.0.1`（任意端口）、`https://fkzfz.github.io` 与 `null`（`file://` 本地打开），其他来源预检返回 403；生产按实际域名收紧 `CORS_ORIGIN_PATTERNS`。
- **注入防护**：所有数据库访问通过 MyBatis-Plus 参数绑定；请求 DTO 使用 Bean Validation 校验长度与格式。
- **不落盘凭据**：仓库内无数据库密码 / JWT 密钥 / 高德 Key；`application.yml` 中为环境变量占位。`backend/target/`、`*.log` 已被 `.gitignore` 忽略。
- **生产前仍需补齐**：HTTPS（反向代理终止 TLS）、登录与顾问接口限流、Refresh Token / 注销黑名单、审计日志、最小权限数据库账号、错误信息脱敏、依赖漏洞扫描。

---

## 与前端的关系

| 前端位置 | 未连后端（静态站 / Pages） | 后端连通且已登录 |
|---|---|---|
| `#/me` 个人中心 | 显示启动说明 + 重新检测按钮 | 登录/注册、行程列表与删除、六枚印章墙打卡、景点关注管理 |
| `#/trip` 保存到我的行程 | 提示未连接并跳转 `#/me` | `POST /api/trips` 写入 MySQL，个人中心可见 |
| `#/spot` 到此打卡 | 同上 | `POST /api/footprints` 幂等打卡，点亮对应印章 |
| `#/advisor` AI 顾问 | 原浏览器端规则引擎 | 走后端 `/api/advisor/chat`（读 `spot_snapshot` 与个人数据）；行程请求生成草稿卡片，确认后才落库；后端失败自动回退本地引擎 |
| 其他页面（首页/天气/风险/运营/评价/设计） | 原本地仿真，完全不受影响 | 同左（仍为浏览器本地仿真，未接后端） |

实现：`js/api.js`（可选后端客户端，超时/错误/401 自动清理会话）、`js/account.js`（个人中心与草稿卡片）、`js/main.js` 中 `__askAdvisor` 的后端优先 + 本地回退。前端默认仅在本机页面（`localhost / 127.0.0.1 / file://`）自动指向 `http://127.0.0.1:8080`；公网静态托管默认保持离线，可用 `?api=` 显式指定后端地址。

---

## 已知边界

- **快照仍是演示种子数据**：`seed.sql` 写入固定时刻的六条快照，用于跑通链路，不是实时闸机/天气；接入真实数据后接口不变。
- **顾问是规则引擎**：`AdvisorService` 按关键词识别 9 类意图并套用模板，不调用大模型；`ai_message.intent` 为后续评测与 LLM 替换留位。
- **未实现的部分**：运营大屏、餐饮排队、场景注入仍为浏览器本地仿真；Refresh Token、角色细粒度权限、限流、Flyway 迁移、Docker Compose 一键启动均未落地。
- **GitHub Pages 不能运行后端**：线上静态站会保持离线降级；要让线上也启用全栈能力，需要把本后端部署到支持 Java 的服务器/容器并配置 `CORS_ORIGIN_PATTERNS` 与 `?api=`。
