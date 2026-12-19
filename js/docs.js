/* ============================================================
 * docs.js — 系统设计说明书（页内渲染，与 docs/ARCHITECTURE.md 同源）
 * ============================================================ */
window.AF = window.AF || {};

AF.DOCS = `
<div class="dsec">
  <h2><span class="n">01</span>总体架构：为什么是「双引擎」</h2>
  <p>同类系统常见两种做法：纯 BI 大屏只能看不能算；纯预测模型只能算不能管。本原型采用<b>同一套流模型承担两个职责</b>——既推进现实态势（数字孪生），又向前推演未来（预测与策略试跑）。这样预测口径与决策口径天然一致，不会出现「预测说 30 分钟后拥堵，但策略系统不知道该怎么改」的断层。</p>
  <div class="layers">
    <div class="layer"><div class="ln">数据接入层</div><div class="lc">
      <span class="lbox">客流热力 1min</span><span class="lbox">小时天气 60min</span><span class="lbox">道路交通 2min</span>
      <span class="lbox">餐饮排队 3min</span><span class="lbox">行为画像 15min</span><span class="lbox">闸机计数 1min</span></div></div>
    <div class="layer"><div class="ln">融合层</div><div class="lc">
      <span class="lbox hl">时空对齐：统一到「分区 × 15min」格网</span><span class="lbox">口径校准：闸机为准，热力做因子</span>
      <span class="lbox">质量评分：时延/缺失/可信度</span><span class="lbox">降级回填</span></div></div>
    <div class="layer"><div class="ln">模型层</div><div class="lc">
      <span class="lbox warn">客流流仿真（节点滞留 + 边容量队列）</span><span class="lbox">前瞻预测（蒙特卡洛 3 抽样）</span>
      <span class="lbox">风险识别（负载 + 增速 + 出口 + 天气）</span><span class="lbox">时变路由（Dijkstra）</span></div></div>
    <div class="layer"><div class="ln">决策层</div><div class="lc">
      <span class="lbox hl">客流调度 Agent</span><span class="lbox hl">路线优化 Agent</span>
      <span class="lbox hl">餐饮调度 Agent</span><span class="lbox hl">安全风控 Agent（一票否决）</span>
      <span class="lbox">仲裁器：体验收益 − 运营成本 + 风险下降</span></div></div>
    <div class="layer"><div class="ln">服务层</div><div class="lc">
      <span class="lbox">运营端：态势 / 告警 / 策略</span><span class="lbox">游客端：行程 / 餐饮 / 实时改线</span>
      <span class="lbox">开放接口：文旅局上报 / 应急联动</span></div></div>
  </div>
  <h3>数据流（一次 15 分钟决策闭环）</h3>
  <pre><code>多源采集 → 时空对齐(zone×tick) → 状态更新(数字孪生)
                              ↓
                    前瞻预测(6h/24 tick, P10-P90)
                              ↓
                    风险扫描(4 级 + 触顶时间 TTE)
                              ↓
        ┌──────── 4 个 Agent 并行提案 ────────┐
        │ 客流调度 / 路线优化 / 餐饮调度 / 安全风控 │
        └──────────────┬───────────────────┘
                       ↓
              仲裁(效用函数 + 安全否决)
                       ↓
        写回仿真状态(策略生效) → 下一 tick 验证效果 → 指标对账</code></pre>
</div>

<div class="dsec">
  <h2><span class="n">02</span>核心数据结构</h2>
  <p>全部围绕两个主键组织：<code>zone_id</code>（空间单元）与 <code>tick</code>（15 分钟时间片）。这样任何多源数据都能落到同一张「分区×时间片」表上，避免时空口径打架。</p>
  <h3>① 分区与路网（静态，可版本化）</h3>
  <pre><code>Zone {
  id: string            // "towerQueue"
  name: string          // "主楼排队区"
  kind: "gate" | "spot" | "artery" | "service" | "trail"
  cap: number           // 舒适容量（体验阈值）
  hard: number          // 硬容量（安全红线，触发强制管控）
  dwell: number         // 平均停留分钟
  outdoor: boolean      // 决定天气权重与降雨迁移方向
  tags: string[]        // 语义标签（landmark/food/culture…），驱动画像偏好生成
  pop: 0..1             // 热度/核心度，画像偏好加权与单向游览触发依据
  x, y: number          // 平面图坐标（非经纬度；经纬度仅用于高德地图展示）
}

Edge {
  id, a, b: string      // 双向连接
  min: number           // 通行时间
  cap: number           // 人/分钟 通行能力（骑行道/索道为运力上限）
  mode: "walk" | "bike" | "cable" | "trail"
  exposure: 0..1        // 天气暴露度：户外段=1，室内段=0
}</code></pre>
  <h3>② 实时状态（每 tick 更新，即数字孪生的全部灵魂）</h3>
  <pre><code>SimState {
  tick, minute
  occ:      { [zoneId]: number }     // 分区在园人数
  backlog:  { [zoneId]: number }     // 想走但走不掉的人（真实拥堵信号）
  pipes:    { [edgeId]: Packet[] }   // 在途客流，Packet{amt, at, target, route, idx}
  closed / extraClosed / zoneClosed  // 路网与分区管控状态
  divertBias / entryFactor           // 策略写回的偏置（带过期时间）
  arrivalRing: number[]              // 每 tick 入园量，用于 5 小时后反推出园需求
  totalIn / totalOut / personMin     // 人流守恒与效率的原始量
}

Packet { amt, at, target: zoneId | "exit", route?: edgeId[], idx? }
// 出园客流用 route 逐段推进，保证「下山→出园」这条链路也被容量约束</code></pre>
  <h3>③ 预测与风险</h3>
  <pre><code>Forecast {
  ticks: number[]                    // 未来 24 个时间片
  zones: { [zoneId]: number[] }      // 中位预测
  ci:    { [zoneId]: { lo: [], hi: [] } }   // 由 3 次到达抖动抽样得到的 P10/P90
}

RiskItem {
  id, name, curr, peak, ratio,        // ratio = peak / cap
  growth, exitRatio, sev, bottleneck, // 四项修正因子
  index: 0~1.35,                      // 综合风险指数
  level: 舒适 | 关注 | 预警 | 管控,
  tte: number | null                  // 距触顶的分钟数（Time-To-Exceed）
}</code></pre>
  <h3>④ 决策提案与裁决</h3>
  <pre><code>Proposal {
  agent: "flow" | "route" | "food" | "safety"
  kind:  "divert" | "openTrail" | "limitGate" | "oneWay" | "reroute"
       | "diningShift" | "foodTruck" | "weatherAlert" | "hardStop"
  target, to?: zoneId
  title, detail: string
  gain:   0~100    // 体验收益
  cost:   0~100    // 运营成本（人力、摆渡、折扣）
  riskDelta: float // 对风险指数的影响（负数为降低）
  hard?: boolean   // 安全红线，跳过仲裁直接执行
  effect: { bias | openEdge | entryFactor | zoneClosed | oneWay
          | diningBias | truck | closeOutdoor, ticks }
}

Decision = Proposal & { verdict: "adopt"|"reject"|"veto", score, reason }</code></pre>
</div>

<div class="dsec">
  <h2><span class="n">03</span>模块接口</h2>
  <table><thead><tr><th>模块</th><th>核心接口</th><th>输入 → 输出</th></tr></thead><tbody>
  <tr><td>融合</td><td><b>AF.interpWeather(minute)</b> / <b>AF.arrivalsAt(minute, roadSat)</b></td><td>时间 → 插值天气、切片到达量</td></tr>
  <tr><td>仿真</td><td><b>Sim.step()</b> / <b>Sim.clone()</b></td><td>推进 1 tick；克隆用于前瞻与 what-if</td></tr>
  <tr><td>预测</td><td><b>Sim.forecast(horizon=24, samples=3)</b></td><td>→ Forecast（中位 + 区间）</td></tr>
  <tr><td>风险</td><td><b>AF.Risk.scan(sim, fc)</b></td><td>→ { rows, parkLoad, alerts, worst }</td></tr>
  <tr><td>餐饮</td><td><b>AF.Dining.snapshot(sim)</b></td><td>→ 各点排队人数与等待分钟</td></tr>
  <tr><td>决策</td><td><b>Agents.cycle(sim, fc, risk, dining)</b></td><td>→ 决策流水 + 策略写回状态</td></tr>
  <tr><td>路由</td><td><b>Router.path(from,to)</b> / <b>Router.itinerary(opts)</b></td><td>→ 路径 / 带时刻的行程计划</td></tr>
  <tr><td>指标</td><td><b>Metrics.observe(sim)</b> / <b>.store(sim, fc)</b> / <b>.summary(sim)</b></td><td>→ MAPE / PICP / 拥堵时长 / 基尼</td></tr>
  </tbody></table>
  <h3>对外 REST 契约（生产化时按此暴露）</h3>
  <pre><code>GET  /api/v1/state?at=now            → { tick, occ, risk, weather, sources_health }
GET  /api/v1/forecast?zone=all&h=6   → { ticks, zones, ci }
GET  /api/v1/risk                    → { rows[], parkLevel, alerts[] }
POST /api/v1/decide                  → { proposals[], decisions[], active_policies[] }
GET  /api/v1/itinerary?persona=youth&must=summit,glassWalk
POST /api/v1/policy                  → { kind, target, ttl }   // 人工干预/放行
GET  /api/v1/metrics?from=&to=       → { mape, picp, congestion_min, gini, ... }</code></pre>
  <div class="note">生产落地建议：状态用 Redis（tick 级 KV）+ 时序库（InfluxDB/ClickHouse）双写；预测与决策用独立 worker 每 15 分钟跑批，避免请求路径上做重计算；游客端读缓存，容忍 60 秒陈旧。</div>
</div>

<div class="dsec">
  <h2><span class="n">04</span>主要决策逻辑</h2>
  <h3>① 客流演进（数字孪生内核）</h3>
  <p>本质是<b>带容量约束的排队网络</b>。每个分区是滞留站，每条边是有通行上限的通道：</p>
  <pre><code>驻留概率     p_leave = 1 − exp(−Δt / dwell_eff)
有效停留     dwell_eff = dwell × 画像系数 × (户外 ? 1−0.45·sev : 1+0.35·sev)
去向权重     w(to) = bias × reachAttr(to) × 天气可用度 ÷ (1 + 1.6·load(to)) ÷ √min
边放行       pass = min(demand, cap·Δt·(1−0.15·sev))，溢出退回原节点形成积压
出园需求     出境量 = arrivalRing[tick−20] × (1+0.35·sev)   // 5 小时后反推，保证人流守恒</code></pre>
  <p>其中 <code>reachAttr</code> 是「可达吸引力」：去排队区或中转节点，往往是为了它背后的核心景点（如黄鹤楼主楼排队区之于观景层）。若只按节点自身吸引力分配，中转节点会被系统性低估，核心点的拥堵就永远不会被预测到——这是很多仿真系统的隐形错误。</p>
  <h3>② 风险指数</h3>
  <pre><code>ratio  = 未来 6h 峰值 / 舒适容量
index  = 0.62·min(1.35, ratio) + 0.14·growth + 0.10·(1 − exitRatio)
       + 0.10·sev + 0.04·bottleneck
等级    ratio &lt;0.70 舒适 | &lt;0.90 关注 | &lt;1.05 预警 | ≥1.05 管控
TTE    预测序列中首次 ≥ 舒适容量的时间距离（分钟）</code></pre>
  <p>四项修正的实际意义：<b>growth</b> 抓「涨得快但还没满」的隐性风险；<b>exitRatio</b> 抓「进得来出不去」（出口通行能力 ÷ 该区周转需求）；<b>sev</b> 反映雨天运力衰减与疏散难度；<b>bottleneck</b> 对登楼口、轮渡、窄巷等单通道设施加权。</p>
  <h3>③ 多智能体协同（提案 → 仲裁 → 写回）</h3>
  <pre><code>安全否决（先于评分，不可被收益覆盖）：
  · 提案向 ratio &gt; 0.95 的分区导入客流，且 gain &lt; 70        → veto
  · 强降雨(sev &gt; 0.5)时开放山地步道                        → veto
  · 任何提案导致唯一疏散通道关闭                            → veto

效用评分：
  score = 0.45·gain/100 − 0.25·costAdj/100 + 0.40·max(0, −riskDelta)
  costAdj = cost + max(0, 目标区餐饮等待 − 25) × 0.8
  // 「把人送到已排队的区域」要付隐性成本，这正是三个 Agent 冲突的调和点

去重：同类策略每轮最多 1 条（divert 按目标分区区分），全园每轮最多 3 条
执行：优先级 安全 &gt; 调度，硬约束策略（hardStop）跳过仲裁直接落地</code></pre>
  <h3>④ 动态路线规划</h3>
  <pre><code>边代价 cost(e→to) = 通行时间 min
                  + 排队等待 (在途人数 + 0.5×积压) / 通行能力
                  + 拥挤惩罚 max(0, load−0.85)×34
                  + 天气暴露 exposure×sev×9
                  + 封闭/单向惩罚
选点评分 score(poi) = 偏好(必去项=100) ÷ max(1, 路程 + 0.8×排队)
约束：到达时刻 + 停留 + 返程 ≤ 闭园 − 20min；已游点位不重复；管控分区自动剔除</code></pre>
</div>

<div class="dsec">
  <h2><span class="n">05</span>游客端与运营端输出</h2>
  <div class="grid2">
    <div class="mini"><div class="mk">游客端 · 行程建议</div><div class="mv">时刻 + 点位 + 排队 + 备选</div></div>
    <div class="mini"><div class="mk">运营端 · 监控告警</div><div class="mv">等级 + 触顶时间 + 建议动作 + 触达渠道</div></div>
  </div>
  <h3>游客端输出样例</h3>
  <pre><code>{
  "persona": "亲子家庭",
  "stops": [
    { "arrive": "10:15", "zone": "主楼排队区", "queue": 6,  "stay": 40,
      "tip": "此刻人流较松，适合拍照" },
    { "arrive": "11:40", "zone": "中枢演艺广场", "queue": 0, "stay": 35,
      "tip": "室内避雨 + 演出 12:00 开场，建议提前 10 分钟入场" },
    { "arrive": "13:00", "zone": "落梅轩园林区", "queue": 28, "stay": 30,
      "tip": "排队约 28 分钟，可先取号再去附近文创小店" }
  ],
  "walk": 46, "wait": 34, "ret": 8, "endAt": "15:20",
  "riskNote": "已避开当前管控分区"
}</code></pre>
  <h3>运营端告警规范</h3>
  <table><thead><tr><th>等级</th><th>触发条件</th><th>建议动作</th><th>触达</th></tr></thead><tbody>
  <tr><td>蓝 · 舒适</td><td>ratio &lt; 0.70</td><td>常规巡检</td><td>无</td></tr>
  <tr><td>黄 · 关注</td><td>0.70 ≤ ratio &lt; 0.90 或 TTE &lt; 60min</td><td>预备分流话术、增派 2 名引导员</td><td>值班群</td></tr>
  <tr><td>橙 · 预警</td><td>0.90 ≤ ratio &lt; 1.05</td><td>启动分流、开放备用通道、广播诱导</td><td>值班群 + 现场广播</td></tr>
  <tr><td>红 · 管控</td><td>ratio ≥ 1.05 或 接近硬容量</td><td>只出不进、单向循环、应急疏散通道就位</td><td>指挥中心 + 上级文旅局</td></tr>
  <tr><td>黑 · 安全事件</td><td>天气 sev &gt; 0.6 / 设施故障 / 超硬容量</td><td>关闭高危项目、全域广播、启动预案</td><td>全渠道 + 应急联动</td></tr>
  </tbody></table>
</div>

<div class="dsec">
  <h2><span class="n">06</span>关键边界条件与异常处理</h2>
  <p>这套系统的失效点几乎都在边界上，而不是在正常态。以下每条都在原型里可复现（用工具条的「场景注入」）。</p>
  <table><thead><tr><th>边界/异常</th><th>后果</th><th>处理策略</th></tr></thead><tbody>
  <tr><td><b>天气突变</b>（雨强 0→6mm/h，30min 内）</td><td>户外区 30 分钟内流失 40%+，室内展馆骤增，预测失真</td><td>天气源触发后<b>立即重算</b>而非等下一轮；户外 dwell×0.55、室内×1.35；通行能力按 1−0.15·sev 打折；安全 Agent 抢先提案关闭高敏感户外点位</td></tr>
  <tr><td><b>设施故障停运</b>（摩天轮 / 索道 / 摆渡）</td><td>相关分区变孤岛，需求积压，TTE 迅速归零</td><td>边容量置 0 → 路由自动改走替代路径；不可达 POI 从游客行程剔除并推送替代；恢复后按「先疏散后放行」排队放行，避免二次冲击</td></tr>
  <tr><td><b>入口道路事故</b>（到达量骤降 70%）</td><td>园内预测高估，人力错配</td><td>到达量按饱和度实时修正（sat&gt;0.85 起折减）；预测输入即用修正值，不做二次补偿</td></tr>
  <tr><td><b>团队大巴脉冲</b>（+1500 人/小时）</td><td>入口区短时冲击，闸机与安检成瓶颈</td><td>到达曲线叠加脉冲项；闸机通行能力建模为入口队列，超过即回压到集散区</td></tr>
  <tr><td><b>数据源断流/延迟</b></td><td>状态漂移，告警误报</td><td>三级降级：① 沿用最后有效值（≤2 tick）② 用同期预测值回填 ③ 标记 <code>degraded</code>，指标降权并在顶栏亮红灯；下游决策禁用该源项</td></tr>
  <tr><td><b>多源口径冲突</b>（热力 vs 闸机偏差 &gt;15%）</td><td>人数来回跳，策略抖动</td><td>以闸机为基准（trust 0.97），热力转为<b>校准因子</b>而非独立读数；连续 3 tick 偏差超限则触发设备巡检工单</td></tr>
  <tr><td><b>硬容量突破</b></td><td>踩踏风险，属安全红线</td><td>不受仲裁约束，直接封闭入口（只出不进）；恢复需低于 90% 舒适容量并连续 2 tick 确认，防抖</td></tr>
  <tr><td><b>闭园/夜间</b></td><td>出园率函数突变，模型外推失真</td><td>闭园后切换到清场模式（出园率 50%/tick）；预测窗口自动截断在闭园时刻，不输出跨日预测</td></tr>
  <tr><td><b>数值异常</b>（负数、NaN、超量程）</td><td>图表与指标崩坏</td><td>写入前统一 clamp；人数下限 0；负载上限 3.0；所有除法带分母保护；NaN 一律回落上一有效值</td></tr>
  <tr><td><b>策略抖动</b>（同一分区反复开关）</td><td>现场执行混乱</td><td>策略最小生效 4 tick；同类去重；解除条件（&lt;90% 舒适容量 + 连续 2 tick）比触发条件更严格</td></tr>
  </tbody></table>
</div>

<div class="dsec">
  <h2><span class="n">07</span>效果评价与落地取舍</h2>
  <div class="grid3">
    <div class="mini"><div class="mk">预测侧</div><div class="mv">MAPE &lt; 12% / PICP 80%±10</div></div>
    <div class="mini"><div class="mk">决策侧</div><div class="mv">拥堵时长 −30% / 基尼 &lt; 0.35</div></div>
    <div class="mini"><div class="mk">工程侧</div><div class="mv">响应 &lt; 45min / 可用率 &gt; 99%</div></div>
  </div>
  <h3>为什么不用纯深度学习预测</h3>
  <p>景区客流是<b>强结构、弱数据</b>场景：单园区历史样本往往不足两年，节假日样本更少，LSTM/Transformer 容易过拟合到「去年那场雨」而不是「雨」本身。流模型的可解释性让运营方能追问「为什么预测这里会堵」，并直接在同一个模型上试跑策略——这是黑箱模型做不到的。真实落地建议：<b>流模型打底 + LightGBM 残差修正</b>，用过去 7 天同期的预测残差做微调，既保留结构先验，又吸收数据规律。</p>
  <h3>分期落地路径</h3>
  <ul>
    <li><b>一期（4-6 周）</b>：接入闸机 + 高德天气 + 景点客流，先做「分区计数 + 阈值告警」，不做预测。目标是让现场相信数据。</li>
    <li><b>二期（8-10 周）</b>：上线流模型与 6 小时预测，风险分级，人工决策为主、系统只给建议。</li>
    <li><b>三期</b>：开放 Agent 提案，先只放开「餐饮错峰」这类低风险动作，验证采纳率与副作用。</li>
    <li><b>四期</b>：游客端行程服务上线，形成「运营调度 + 游客引导」双轮，此时体验指标才会真正改善。</li>
  </ul>
  <div class="note">原型边界说明：本原型用确定性仿真数据驱动，用于验证架构、口径与决策闭环是否自洽；接入真实数据时，需替换 <code>af-model.js</code> 的到达曲线、分区容量与转移偏好三处标定参数，其余逻辑不变。</div>
</div>`;
