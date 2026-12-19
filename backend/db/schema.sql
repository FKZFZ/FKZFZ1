-- ============================================================
-- 武汉智慧文旅 · 全栈后端数据库结构（MySQL 8.0）
-- 与 docs/多源时空_全栈升级方案.md 的 32 表规划对应：本文件为 M1 最小可运行子集（10 张表）
-- 说明：本文件只包含表结构，不含任何凭据；请用具备建库权限的账号执行。
--   mysql -h 127.0.0.1 -P 3306 -u root -p < backend/db/schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS wuhan_tourism
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_general_ci;

USE wuhan_tourism;

-- 1. 用户
CREATE TABLE IF NOT EXISTS app_user (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  username      VARCHAR(32)  NOT NULL COMMENT '登录名（3-20 位字母数字下划线）',
  password_hash VARCHAR(100) NOT NULL COMMENT 'BCrypt 哈希，永不存明文',
  nickname      VARCHAR(40)  NOT NULL COMMENT '展示昵称',
  role          VARCHAR(16)  NOT NULL DEFAULT 'USER' COMMENT 'USER / OPERATOR / ADMIN',
  status        TINYINT      NOT NULL DEFAULT 1 COMMENT '1 正常 0 禁用',
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户账号';

-- 2. 景点（种子数据来自前端 js/spots.js 的景点标定）
CREATE TABLE IF NOT EXISTS spot (
  spot_id         VARCHAR(32)  NOT NULL,
  name            VARCHAR(64)  NOT NULL,
  seal            VARCHAR(8)   NOT NULL COMMENT '主题印章字',
  en              VARCHAR(80)  DEFAULT NULL,
  district        VARCHAR(64)  DEFAULT NULL,
  theme           VARCHAR(24)  NOT NULL COMMENT 'gufeng/eco/wenbo/market/river/chan',
  theme_name      VARCHAR(32)  DEFAULT NULL,
  adcode          VARCHAR(12)  DEFAULT NULL,
  lat             DECIMAL(10,6) DEFAULT NULL,
  lng             DECIMAL(10,6) DEFAULT NULL,
  tagline         VARCHAR(120) DEFAULT NULL,
  ticket          VARCHAR(60)  DEFAULT NULL,
  open_text       VARCHAR(80)  DEFAULT NULL,
  area            VARCHAR(60)  DEFAULT NULL,
  intro           TEXT         DEFAULT NULL,
  highlights_json JSON         DEFAULT NULL COMMENT '游玩项目列表（与前端 spots.js 同构）',
  sort_order      INT          NOT NULL DEFAULT 0,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (spot_id),
  KEY idx_spot_sort (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='景点档案';

-- 3. 景点态势快照（按 15 分钟 tick 存储；当前为演示种子数据，可替换为真实闸机/天气接入）
CREATE TABLE IF NOT EXISTS spot_snapshot (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  spot_id       VARCHAR(32)  NOT NULL,
  tick_time     DATETIME     NOT NULL COMMENT '快照时刻（15 分钟对齐）',
  weather       VARCHAR(24)  NOT NULL,
  temp_c        DECIMAL(4,1) NOT NULL,
  occupancy     INT          NOT NULL COMMENT '在园人数',
  capacity      INT          NOT NULL COMMENT '舒适承载量',
  crowd_level   VARCHAR(16)  NOT NULL COMMENT '舒适 / 较舒适 / 拥挤 / 饱和',
  risk_level    VARCHAR(16)  NOT NULL COMMENT '低 / 中 / 高',
  risk_note     VARCHAR(255) DEFAULT NULL,
  forecast_peak INT          DEFAULT NULL COMMENT '预测峰值人数',
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_snapshot_spot_time (spot_id, tick_time),
  KEY idx_snapshot_spot (spot_id, tick_time DESC),
  CONSTRAINT fk_snapshot_spot FOREIGN KEY (spot_id) REFERENCES spot (spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='景点时空态势快照';

-- 4. 用户行程
CREATE TABLE IF NOT EXISTS user_trip (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  user_id    BIGINT       NOT NULL,
  spot_id    VARCHAR(32)  NOT NULL,
  title      VARCHAR(100) NOT NULL,
  persona    VARCHAR(24)  DEFAULT NULL,
  plan_date  DATE         DEFAULT NULL,
  status     VARCHAR(16)  NOT NULL DEFAULT 'SAVED' COMMENT 'SAVED / ONGOING / DONE',
  source     VARCHAR(16)  NOT NULL DEFAULT 'MANUAL' COMMENT 'MANUAL 手动保存 / AI_DRAFT 顾问草稿确认',
  summary    VARCHAR(255) DEFAULT NULL,
  deleted    TINYINT      NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_trip_user (user_id, created_at),
  KEY idx_trip_spot (spot_id),
  CONSTRAINT fk_trip_user FOREIGN KEY (user_id) REFERENCES app_user (id),
  CONSTRAINT fk_trip_spot FOREIGN KEY (spot_id) REFERENCES spot (spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户行程';

-- 5. 行程点位
CREATE TABLE IF NOT EXISTS trip_item (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  trip_id     BIGINT       NOT NULL,
  seq         INT          NOT NULL COMMENT '顺序（从 1 开始）',
  arrive_time VARCHAR(5)   NOT NULL COMMENT '建议到达时间 HH:mm',
  title       VARCHAR(100) NOT NULL,
  stay_min    INT          NOT NULL DEFAULT 0 COMMENT '建议停留分钟',
  queue_min   INT          NOT NULL DEFAULT 0 COMMENT '预计排队分钟',
  tip         VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_item_trip (trip_id, seq),
  CONSTRAINT fk_item_trip FOREIGN KEY (trip_id) REFERENCES user_trip (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='行程点位明细';

-- 6. 用户足迹（六个景点各一枚印章，用户维度唯一）
CREATE TABLE IF NOT EXISTS user_footprint (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  user_id    BIGINT       NOT NULL,
  spot_id    VARCHAR(32)  NOT NULL,
  note       VARCHAR(200) DEFAULT NULL,
  visited_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  stamp_code VARCHAR(48)  NOT NULL COMMENT '印章编号（展示与防伪）',
  PRIMARY KEY (id),
  UNIQUE KEY uk_fp_user_spot (user_id, spot_id),
  KEY idx_fp_spot (spot_id),
  CONSTRAINT fk_fp_user FOREIGN KEY (user_id) REFERENCES app_user (id),
  CONSTRAINT fk_fp_spot FOREIGN KEY (spot_id) REFERENCES spot (spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户足迹 / 印章';

-- 7. 用户关注订阅（客流阈值提醒）
CREATE TABLE IF NOT EXISTS user_subscription (
  id              BIGINT   NOT NULL AUTO_INCREMENT,
  user_id         BIGINT   NOT NULL,
  spot_id         VARCHAR(32) NOT NULL,
  crowd_threshold INT      NOT NULL DEFAULT 80 COMMENT '负载率阈值百分比 10-100',
  enabled         TINYINT  NOT NULL DEFAULT 1,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_sub_user_spot (user_id, spot_id),
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id) REFERENCES app_user (id),
  CONSTRAINT fk_sub_spot FOREIGN KEY (spot_id) REFERENCES spot (spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户关注与阈值订阅';

-- 8. AI 会话
CREATE TABLE IF NOT EXISTS ai_conversation (
  id         BIGINT       NOT NULL AUTO_INCREMENT,
  user_id    BIGINT       NOT NULL,
  spot_id    VARCHAR(32)  DEFAULT NULL,
  title      VARCHAR(100) DEFAULT NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_conv_user (user_id, updated_at),
  CONSTRAINT fk_conv_user FOREIGN KEY (user_id) REFERENCES app_user (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI 顾问会话';

-- 9. AI 消息（含意图标注，供评测与审计）
CREATE TABLE IF NOT EXISTS ai_message (
  id              BIGINT      NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT      NOT NULL,
  role            VARCHAR(12) NOT NULL COMMENT 'user / assistant / tool',
  content         TEXT        NOT NULL,
  intent          VARCHAR(32) DEFAULT NULL,
  created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_msg_conv (conversation_id, id),
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES ai_conversation (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI 顾问消息';

-- 10. AI 草稿（写操作必须经用户确认后才落库）
CREATE TABLE IF NOT EXISTS ai_draft (
  id              BIGINT      NOT NULL AUTO_INCREMENT,
  user_id         BIGINT      NOT NULL,
  conversation_id BIGINT      DEFAULT NULL,
  type            VARCHAR(24) NOT NULL COMMENT 'TRIP_PLAN',
  spot_id         VARCHAR(32) NOT NULL,
  payload_json    TEXT        NOT NULL COMMENT '草稿载荷（JSON）',
  status          VARCHAR(12) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING / CONFIRMED / CANCELLED',
  result_trip_id  BIGINT      DEFAULT NULL COMMENT '确认后生成的行程 id',
  created_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at      DATETIME    DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_draft_user (user_id, status),
  KEY idx_draft_conv (conversation_id),
  CONSTRAINT fk_draft_user FOREIGN KEY (user_id) REFERENCES app_user (id),
  CONSTRAINT fk_draft_spot FOREIGN KEY (spot_id) REFERENCES spot (spot_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI 待确认草稿';
