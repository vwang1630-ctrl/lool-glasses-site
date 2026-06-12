# lool.work — D1 数据库 Schema

> **D1 实例**：`lool-work` (`d6e85c72-d1ff-4b7f-b460-3fa5ea36ede5`)，region `APAC/SIN`
>
> **本文档生成时间**：基于 migrations 0001–0036 + 远程 D1 PRAGMA dump 实测。
>
> **约定**：
>
> - 时间戳统一 `INTEGER`（Unix epoch **毫秒**），DEFAULT `unixepoch() * 1000`
> - 金额统一 `INTEGER` cents：retail USD cents（`*_cents`），cost CNY cents（`*_cny_cents`）
> - 多语言字段统一 `*_json` TEXT 存 `{"zh":"…","en":"…",…}` map（10 种语言可选，`pickLang()` fallback en）
> - 软删除统一 `archived_at INTEGER`（NULL = 活跃）
> - PK 常用 `nanoid(21)` 或可读 slug
> - 布尔统一 `INTEGER CHECK (col IN (0,1))`

---

## 表清单

| 域     | 表                | 行数 | 用途                                                                      |
| ------ | ----------------- | ---- | ------------------------------------------------------------------------- |
| 商品   | `products`        | 7    | 镜架商品主表，10-语 JSON 文案                                             |
| 商品   | `product_colors`  | 48   | 镜框颜色变体（每商品 N 色，images 数组）                                  |
| 营销   | `home_banners`    | 4    | 首页 4 个 banner 槽位                                                     |
| 镜片   | `lens_brands`     | 6    | 镜片品牌字典（inhouse / mingyue / kammy / zeiss / conant / hanchuang）    |
| 镜片   | `lens_skus`       | 25   | 销售层镜片 SKU（`colors_json` 多色 + `supplier_costs_json` 多供应商成本） |
| 镜片   | `lens_addons`     | 6    | 镀膜 / 加工服务（AR / 防蓝光 / etc）                                      |
| 供应商 | `lens_suppliers`  | 3    | 镜片厂字典（migration 0036 从 suppliers 拆出来）                          |
| 供应商 | `frame_suppliers` | 2    | 镜框工厂字典（migration 0036）                                            |
| 供应商 | `suppliers`       | 0    | 非生产类供应商：payment / logistics（生产 lens/frame 行已搬走）           |
| 处方   | `prescriptions`   | 0    | 验光处方（manual / upload / measure-pd / readers）                        |
| 订单   | `orders`          | 0    | 订单主表                                                                  |
| 订单   | `order_items`     | 0    | 订单明细（含 `lens_color_snapshot`）                                      |
| 物流   | `shipments`       | 0    | 物流单                                                                    |
| 物流   | `shipment_events` | 0    | 物流轨迹                                                                  |
| 账号   | `order_otp`       | 0    | 邮箱 OTP（查单 / 处方查询）                                               |
| 账号   | `admin_users`     | 1    | 后台管理员                                                                |
| 账号   | `addresses`       | 4    | 顾客地址簿（1 email → N 地址，is_default 标志，cap = 10，migration 0056） |

---

## 商品域（products + product_colors）

### `products` — 镜架商品主表

```sql
CREATE TABLE products (
  -- 标识
  id                          TEXT PRIMARY KEY,            -- nanoid(21) 或 'p-pres-01'
  slug                        TEXT NOT NULL UNIQUE,        -- URL slug, e.g. 'aurora-tortoise'

  -- 分类
  product_kind                TEXT NOT NULL CHECK (product_kind IN ('eyeglasses','sunglasses','accessory')),
  category                    TEXT,                         -- 营销 sub-category, e.g. 'presbyopia' | 'myopia'

  -- 框型属性（enum 来自 zeelool 2101 商品实测分布）
  shape                       TEXT,                         -- 9 形状: round | square | rectangle | aviator
                                                            -- cateye | oval | butterfly | browline | geometric
  rim_type                    TEXT CHECK (rim_type IN ('Full Rim','Semi Rim','Rimless')),
  size_class                  TEXT CHECK (size_class IN ('Narrow','Medium','Wide','Extra Wide','Custom')),
  thickness                   TEXT CHECK (thickness IN ('thin frame','normal frame','thick frame')),
  material                    TEXT,                         -- acetate | metal | tr90 | titanium

  -- 物理尺寸（mm）
  lens_width_mm               INTEGER,
  bridge_mm                   INTEGER,
  temple_mm                   INTEGER,
  frame_width_mm              INTEGER,
  lens_height_mm              REAL,
  weight_g                    REAL,
  bridge_fit                  TEXT CHECK (bridge_fit IN ('Universal Fit','Low Fit','Asian Fit')),
  spring_hinge                INTEGER NOT NULL DEFAULT 0,
  adjustable_nosepads         INTEGER NOT NULL DEFAULT 0,

  -- 风格 / 受众
  style                       TEXT,                         -- 'minimal' | 'business' | 'character' | 'classic'
  is_kids                     INTEGER NOT NULL DEFAULT 0,
  genders_json                TEXT,                         -- '["unisex","women","men"]'
  face_shape_tags_json        TEXT,                         -- '["round","oval"]' 给"圆脸适合"导购用

  -- 镜片兼容（一级分类，3 选 N，由 0018 引入）
  supports_reader             INTEGER NOT NULL DEFAULT 1,   -- 老花/阅读
  supports_single_vision      INTEGER NOT NULL DEFAULT 1,   -- 单光（近视/远视/阅读距离）
  supports_non_prescription   INTEGER NOT NULL DEFAULT 1,   -- 平光/无度数
  supports_progressive        INTEGER NOT NULL DEFAULT 0,   -- 渐进多焦
  supports_transitions        INTEGER NOT NULL DEFAULT 0,   -- 变色（photochromic）
  is_frame_only_eligible      INTEGER NOT NULL DEFAULT 1,   -- 仅镜框订单是否允许

  -- 价格
  price_cents                 INTEGER NOT NULL CHECK (price_cents >= 0),
  original_price_cents        INTEGER,                      -- 划线原价
  currency                    TEXT NOT NULL DEFAULT 'USD',

  -- 营销 / 评分
  rating                      REAL NOT NULL DEFAULT 0,
  review_count                INTEGER NOT NULL DEFAULT 0,
  is_new                      INTEGER NOT NULL DEFAULT 0,
  bestseller                  INTEGER NOT NULL DEFAULT 0,

  -- 多语言文案（JSON map）— 全部 10 种语言：en / zh / ja / ko / es / fr / de / it / pt / ar
  -- 形如 {"en":"...","zh":"...","ja":"...","ko":"...","es":"...","fr":"...",
  --      "de":"...","it":"...","pt":"...","ar":"..."}
  -- `en` 必填；其他 9 种缺失时由前端 `pickLang()` fallback 到 en。
  -- 不允许只填 zh+en —— GEO 多语言 indexing 依赖每个语言都有真实内容。
  name_json                   TEXT,                         -- 商品名（10 lang）
  intro_json                  TEXT,                         -- PDP 副标题（10 lang）
  description_json            TEXT,                         -- 长描述（10 lang）
  highlights_json             TEXT,                         -- 高亮 bullet 数组按语言分组：
                                                            -- {"en":[...],"zh":[...],"ja":[...],...
                                                            --  "ko":[...],"es":[...],"fr":[...],
                                                            --  "de":[...],"it":[...],"pt":[...],"ar":[...]}

  -- 供应链（migration 0036）
  supplier_costs_json         TEXT,                          -- 多供应商成本 + 内部 SKU 编码
                                                              -- shape: { "<frame_supplier_id>": { "cost_cny_cents": int|null,
                                                              --                                    "supplier_sku_code": text|null } }
                                                              -- key 引用 frame_suppliers.id；NULL = 还没挂任何工厂

  -- 时间戳
  created_at                  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at                  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  archived_at                 INTEGER                        -- 软删除
);

CREATE INDEX idx_products_kind        ON products(product_kind, archived_at);
CREATE INDEX idx_products_category    ON products(category, archived_at);
CREATE INDEX idx_products_progressive ON products(supports_progressive, archived_at);
CREATE INDEX idx_products_bestseller  ON products(bestseller, archived_at);
```

### `product_colors` — 镜框颜色变体

```sql
CREATE TABLE product_colors (
  id              TEXT PRIMARY KEY,                          -- 'pc-{product_id}-{color_id}'
  product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color_id        TEXT NOT NULL,                             -- 'tortoise' | 'black' | 'gold' | ...
  hex             TEXT NOT NULL,                             -- '#8c5a2b'
  sort_order      INTEGER NOT NULL DEFAULT 0,                -- 展示排序
  tryon_image_url TEXT,                                      -- 透明 PNG 单独存（覆盖透视，AR 试戴用）
  images_json     TEXT,                                      -- JSON 数组，[0] 是 hero，依次 angle/side/folded
  label_json      TEXT,                                      -- 10 lang 颜色显示名：{"en":"Tortoise","zh":"玳瑁","ja":"べっ甲",
                                                             --                    "ko":"토터스","es":"Carey","fr":"Écaille",
                                                             --                    "de":"Schildpatt","it":"Tartaruga","pt":"Tartaruga","ar":"سلحفاة"}
  UNIQUE (product_id, color_id)
);

CREATE INDEX idx_product_colors_product ON product_colors(product_id, sort_order);
```

---

## 营销域（home_banners）

### `home_banners` — 首页 4 个 banner 槽位

```sql
CREATE TABLE home_banners (
  id              TEXT PRIMARY KEY,
  slot            INTEGER NOT NULL,                          -- 1 / 2 / 3 / 4 槽位号
  product_id      TEXT NOT NULL REFERENCES products(id),
  image_url       TEXT NOT NULL,
  active          INTEGER NOT NULL DEFAULT 1,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  -- 多语言文案（10 lang JSON map）
  eyebrow_json    TEXT,
  title_json      TEXT,
  sub_json        TEXT,
  subtitle_json   TEXT,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

---

## 镜片域（lens_brands + lens_skus + lens_addons + supplier 链）

### `lens_brands` — 镜片品牌字典

```sql
CREATE TABLE lens_brands (
  id              TEXT PRIMARY KEY,                          -- 'inhouse' | 'mingyue' | 'essilor' | 'zeiss' | 'transitions'
  name_json        TEXT NOT NULL,                            -- '{"zh":"...","en":"...",...}'（migration 0035）
  description_json TEXT,                                     -- '{"zh":"...","en":"..."}' 或 NULL
  hero_img_url    TEXT,                                      -- 品牌 logo / banner
  tier            TEXT CHECK (tier IN ('budget','mainstream','premium','luxury')),
  active          INTEGER NOT NULL DEFAULT 1,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `lens_skus` — 销售层镜片 SKU

> **2026-04 重要变更**（migration 0023）：`color TEXT` 单列被 `colors_json TEXT` 数组替代。
> 一个 SKU 可以支持多种颜色；购物车下单时由 `lens_sku_id × 用户选的颜色` 共同决定。
> `colors_json IS NULL` 表示该 SKU 无色变体（默认色，前端不显示选色 UI）。

```sql
CREATE TABLE lens_skus (
  id                  TEXT PRIMARY KEY,                       -- e.g. 'zeiss-sv-bluelight-1.67-pro'
  brand_id            TEXT NOT NULL REFERENCES lens_brands(id),
  brand_line          TEXT,                                   -- 'Signature' / 'GEN8' / NULL

  -- 分类（wizard 过滤维度）
  prescription_type   TEXT NOT NULL CHECK (prescription_type IN
                        ('single-vision','progressive','reading','non-prescription',
                         'sunglasses-prescription','sunglasses-non-prescription','frame-only')),
  category            TEXT NOT NULL CHECK (category IN
                        ('frame-only','standard','blue-light','photochromic',
                         'photochromic-blue-combo','transitions','driving',
                         'color-tinted','polarized','classic-progressive')),
  refractive_index    REAL NOT NULL,                          -- 1.50 / 1.57 / 1.61 / 1.67 / 1.71 / 1.74
  is_premium_material INTEGER NOT NULL DEFAULT 0,             -- MR™ Pro / 蔡司钻立方 / 等

  -- 颜色变体（migration 0023）
  colors_json         TEXT,                                   -- JSON 数组 ["dark-gray","amber",...]
                                                              -- NULL = 单色/默认色，无 picker

  -- 价格
  retail_cents        INTEGER NOT NULL,                       -- USD cents — 用户支付
  supplier_costs_json TEXT,                                   -- 多供应商成本 + 内部 SKU 编码（migration 0034）
                                                              -- shape: { "<supplier_id>": { "cost_cny_cents": int|null,
                                                              --                              "supplier_sku_code": text|null } }
                                                              -- NULL = 还没挂任何供应商；履约时按 cost 最低 active 行选

  -- 展示文案（10-lang JSON map；NULL = 不覆盖，前端按规则自动拼接）
  display_name_json   TEXT,                                   -- '{"zh":"...","en":"...",...}'
  description_json    TEXT,
  hero_img_url        TEXT,                                   -- 单 SKU 图（R2）
  recommended         INTEGER NOT NULL DEFAULT 0,             -- 推荐打勾

  -- 度数限制（wizard 用来 gray-out）
  sph_min, sph_max    REAL,
  cyl_min, cyl_max    REAL,
  add_min, add_max    REAL,                                   -- 老花/渐进 add

  -- 状态 + 时间戳
  active              INTEGER NOT NULL DEFAULT 1,
  sort_order          INTEGER NOT NULL DEFAULT 0,
  created_at          INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at          INTEGER NOT NULL DEFAULT (unixepoch() * 1000),

  UNIQUE (brand_id, brand_line, prescription_type, category, refractive_index, is_premium_material)
);

CREATE INDEX idx_lens_skus_filter         ON lens_skus(prescription_type, active, brand_id, category, refractive_index);
CREATE INDEX idx_lens_skus_brand_active   ON lens_skus(brand_id, active);
```

### `lens_addons` — 镀膜与加工服务

```sql
CREATE TABLE lens_addons (
  id                          TEXT PRIMARY KEY,
  kind                        TEXT NOT NULL,                  -- 'coating' | 'service' | 'thinning' | ...
  retail_cents                INTEGER NOT NULL,
  cost_cny_cents              INTEGER,
  applies_to_kinds_json       TEXT,                            -- JSON 数组限制某些 prescription_type
  applies_to_categories_json  TEXT,                            -- JSON 数组限制某些 category
  label_json                  TEXT NOT NULL,                  -- '{"zh":"...","en":"...",...}'（migration 0035）
  description_json            TEXT,
  active                      INTEGER NOT NULL DEFAULT 1,
  sort_order                  INTEGER NOT NULL DEFAULT 0
);
```

---

## 供应商域

migration 0036 把生产供应商按业务领域拆成两张表：

- `lens_suppliers` — 镜片厂 / 镜片实验室。被 `lens_skus.supplier_costs_json` 的 key 引用。
- `frame_suppliers` — 镜框工厂 / 配件工厂。被 `products.supplier_costs_json` 的 key 引用。

原 `suppliers` 表保留给非生产类供应商（payment / logistics），由 `/admin/suppliers-payment` 和 `/admin/suppliers-logistics` 维护。

### `lens_suppliers` / `frame_suppliers` — 共用 schema

```sql
CREATE TABLE lens_suppliers (   -- frame_suppliers schema 完全相同
  id                TEXT PRIMARY KEY,                          -- 'mingyue' / 'zeiss-china' / 'shenzhen-titanium' / ...
  name_zh           TEXT NOT NULL,
  name_en           TEXT NOT NULL,
  config_json       TEXT,                                       -- 供应商专属配置（API 凭据 / 集成参数 / 等）
  contact_person    TEXT,
  contact_email     TEXT,
  contact_phone     TEXT,
  shipping_address  TEXT,
  payment_terms     TEXT,                                       -- 'NET 30' | 'COD' | ...
  lead_time_days    INTEGER,                                    -- 供货周期
  notes             TEXT,
  active            INTEGER NOT NULL DEFAULT 1,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `suppliers` — 非生产类供应商字典（payment / logistics）

```sql
CREATE TABLE suppliers (
  id                TEXT PRIMARY KEY,
  name_zh           TEXT NOT NULL,
  name_en           TEXT NOT NULL,
  kind              TEXT NOT NULL,                              -- 'payment' | 'logistics' (生产 lens/frame 已迁出至 0036)
  config_json       TEXT,
  contact_person    TEXT,
  contact_email     TEXT,
  contact_phone     TEXT,
  shipping_address  TEXT,
  payment_terms     TEXT,
  lead_time_days    INTEGER,
  notes             TEXT,
  active            INTEGER NOT NULL DEFAULT 1,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  created_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

---

## 处方域（prescriptions）

### `prescriptions` — 验光处方

```sql
CREATE TABLE prescriptions (
  id                    TEXT PRIMARY KEY,
  email                 TEXT NOT NULL,                          -- 关联的用户邮箱
  -- 每邮箱最多 3 行，每种 kind 一行（UNIQUE(email,kind)）；POST 走 UPSERT。
  -- single 强制 add_od/add_os = NULL（API 层 strip）；reading/progressive 才写 ADD。
  kind                  TEXT NOT NULL DEFAULT 'single'
                          CHECK (kind IN ('single','reading','progressive')),
  label_zh              TEXT,                                   -- 用户给处方起的标签
  label_en              TEXT,
  source                TEXT NOT NULL,                          -- 'manual' | 'upload' | 'measure-pd' | 'readers'

  -- 双眼度数（OD 右眼 / OS 左眼）
  sph_od, sph_os        REAL,                                   -- 球镜
  cyl_od, cyl_os        REAL,                                   -- 柱镜（散光）
  axis_od, axis_os      INTEGER,                                -- 散光轴向 0-180°
  add_od, add_os        REAL,                                   -- 老花 add

  -- 棱镜（rare）
  prism_od, prism_os    REAL,
  prism_base_od, prism_base_os  TEXT,                           -- 'BU'/'BD'/'BI'/'BO'

  -- 瞳距
  pd_total              REAL,                                   -- 双眼 PD（mm）
  pd_od_half, pd_os_half  REAL,                                 -- 单眼半 PD（mm）

  reader_magnification  REAL,                                   -- 老花放大倍数（仅 source='readers'）

  -- 上传文件（R2 引用）
  upload_r2_key         TEXT,
  upload_filename       TEXT,
  upload_mime           TEXT,

  exam_date             INTEGER,                                -- 验光日期
  notes                 TEXT,
  created_at            INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at            INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE UNIQUE INDEX prescriptions_email_kind_uniq
  ON prescriptions(email, kind);                                -- migration 0055
```

---

## 订单域（orders + order_items）

### `orders` — 订单主表

```sql
CREATE TABLE orders (
  id                  TEXT PRIMARY KEY,                          -- nanoid(21)
  order_number        TEXT NOT NULL UNIQUE,                      -- 用户可见单号 'L-XXXXXX'
  email               TEXT NOT NULL,                             -- 下单邮箱
  status              TEXT NOT NULL DEFAULT 'pending',           -- 'pending'|'paid'|'shipped'|'delivered'|'cancelled'
  content_lang        TEXT,                                      -- 下单时的 UI 语言（10 lang）

  -- 金额（USD cents）
  subtotal_cents      INTEGER NOT NULL,
  shipping_cents      INTEGER NOT NULL DEFAULT 0,
  tax_cents           INTEGER NOT NULL DEFAULT 0,
  total_cents         INTEGER NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'USD',

  -- 收货地址（NN 必填）
  ship_recipient      TEXT NOT NULL,
  ship_country        TEXT NOT NULL,
  ship_zip            TEXT NOT NULL,
  ship_address        TEXT NOT NULL,
  ship_phone           TEXT NOT NULL,

  -- 支付
  payment_provider    TEXT,                                      -- 'airwallex' | 'paypal'
  payment_intent_id   TEXT,
  payment_method      TEXT,
  paid_at             INTEGER,

  shipped_at          INTEGER,
  delivered_at        INTEGER,
  cancelled_at        INTEGER,

  created_at          INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at          INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `order_items` — 订单明细（含镜片 + 镜框颜色快照）

```sql
CREATE TABLE order_items (
  id                              TEXT PRIMARY KEY,
  order_id                        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

  -- 商品 + 镜框颜色快照
  product_id                      TEXT NOT NULL,
  product_slug                    TEXT NOT NULL,
  product_name_zh                 TEXT NOT NULL,
  product_name_en                 TEXT NOT NULL,
  frame_color_id                  TEXT,                          -- 选中的镜框色
  frame_png_snapshot_url          TEXT,
  qty                             INTEGER NOT NULL DEFAULT 1,

  -- 镜片选择快照
  lens_option_id                  TEXT NOT NULL,                 -- = lens_skus.id
  lens_category_snapshot          TEXT NOT NULL,
  lens_index_snapshot             TEXT NOT NULL,
  lens_color_snapshot             TEXT,                          -- 用户从 colors_json 里选中的颜色
                                                                  -- ↑ 跟 frame_color_id 是独立维度
  lens_retail_cents_snapshot      INTEGER NOT NULL,

  -- 关联处方（可选，frame-only 订单为 NULL）
  prescription_id                 TEXT REFERENCES prescriptions(id),

  -- 镀膜 / addon 快照
  addons_json                     TEXT,                          -- '[{"id":"AR","retail_cents":1000}, ...]'

  -- 价格分解（USD cents）
  unit_frame_cents                INTEGER NOT NULL,
  unit_lens_cents                 INTEGER NOT NULL,
  unit_addons_cents               INTEGER NOT NULL DEFAULT 0,
  line_total_cents                INTEGER NOT NULL,              -- = (unit_frame + unit_lens + unit_addons) * qty

  -- 履约
  fulfillment_supplier_sku        TEXT,                          -- 由 supplier_mapping 解析得出
  fulfillment_status              TEXT,
  fulfillment_notes               TEXT
);
```

---

## 物流域（shipments + shipment_events）

### `shipments` — 物流单

```sql
CREATE TABLE shipments (
  id              TEXT PRIMARY KEY,
  order_id        TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  carrier         TEXT,                                            -- 'DHL' | 'USPS' | ...
  tracking_number TEXT,
  status          TEXT NOT NULL DEFAULT 'pending',                 -- 'pending'|'in-transit'|'delivered'|'returned'
  shipped_at      INTEGER,
  delivered_at    INTEGER,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `shipment_events` — 物流轨迹

```sql
CREATE TABLE shipment_events (
  id                TEXT PRIMARY KEY,
  shipment_id       TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  event_at          INTEGER NOT NULL,                              -- 事件发生时间
  location          TEXT,
  status_text_zh    TEXT,                                          -- '已发出' / '清关中' / '已签收'
  status_text_en    TEXT,
  raw_json          TEXT,                                          -- 承运商原 webhook payload
  created_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

---

## 账号域（order_otp + admin_users）

### `order_otp` — 邮箱 OTP（passwordless 查单）

```sql
CREATE TABLE order_otp (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  code_hash   TEXT NOT NULL,                                       -- bcrypt-style hash of 6-digit code
  purpose     TEXT NOT NULL,                                       -- 'view-orders' | 'view-prescription'
  expires_at  INTEGER NOT NULL,                                    -- 默认 +10 分钟
  used_at     INTEGER,                                              -- 一次性，使用后置位
  attempts    INTEGER NOT NULL DEFAULT 0,                          -- 错误次数（≥5 失效）
  created_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `admin_users` — 后台管理员

```sql
CREATE TABLE admin_users (
  id                TEXT PRIMARY KEY,                              -- nanoid(21)
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,                                  -- PBKDF2-SHA256 ($pbkdf2$N$salt$hash 格式)
  role              TEXT NOT NULL,                                  -- 'super-admin' | 'editor' | 'viewer'
  permissions_json  TEXT,                                           -- 细粒度权限 override（可选）
  active            INTEGER NOT NULL DEFAULT 1,
  last_login_at     INTEGER,
  created_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at        INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

### `addresses` — 顾客地址簿（migration 0056）

```sql
CREATE TABLE addresses (
  id          TEXT PRIMARY KEY,                                     -- nanoid(21)（backfill 行为 16-hex）
  email       TEXT NOT NULL,                                        -- 身份键，对齐 prescriptions / orders
  recipient   TEXT NOT NULL,                                        -- 字段名对齐 orders.ship_*
  country     TEXT NOT NULL,
  zip         TEXT NOT NULL,
  address     TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT '',
  is_default  INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX idx_addresses_email ON addresses(email, updated_at DESC);
CREATE UNIQUE INDEX addresses_email_default_uniq
  ON addresses(email) WHERE is_default = 1;                         -- 每 email 至多一条默认
```

约束 & 规则：

- **每 email 上限 10 条**，前端 + `/api/account/addresses` POST + `upsertAddressFromOrder` 三处共同执行。超过时 API 返回 `cap_reached`；自动 upsert 路径会淘汰最旧的非默认行让位给新地址。
- **`is_default`**：partial unique index 保证每 email 至多一行 `is_default = 1`。第一条地址自动 default；删除当前 default 时，PATCH/DELETE handler 把"最近更新"的另一行提升为新 default。
- **去重**：插入新行前按 `(email, lower(recipient), lower(country), lower(zip), lower(address))` 查重，命中就只 bump `updated_at`，不新增。
- **字段名对齐 `orders.ship_*`**：`recipient` / `country` / `zip` / `address` / `phone` 与 orders 表反范式快照同名，checkout 选地址→订单 POST 时不需要重命名映射。
- **migration 0056 回填**：从历史 `orders` 把每 email 的过去收货地址按上述去重规则塞进来；最近一条置为 default；每 email 最多保留 10 条。

---

## Migration 历史（0001 → 0075）

| #    | 文件                                     | 概要                                                                                                                                                                                                                               |
| ---- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001 | `0001_schema.sql`                        | v1 全套 schema                                                                                                                                                                                                                     |
| 0002 | `0002_seed_lens_options.sql`             | v1 lens 数据种子                                                                                                                                                                                                                   |
| 0003 | `0003_seed_products.sql`                 | 设计稿 6 件商品种子                                                                                                                                                                                                                |
| 0004 | `0004_reseed_frame_colors.sql`           | 镜框颜色重新种子                                                                                                                                                                                                                   |
| 0005 | `0005_archive_v1.sql`                    | v1 全表 RENAME 到 `_v1` 后缀                                                                                                                                                                                                       |
| 0006 | `0006_v2_schema.sql`                     | v2 schema rebuild                                                                                                                                                                                                                  |
| 0007 | `0007_v2_seed.sql`                       | v2 镜片维度表种子（含明月 xlsx 158 行 catalog）                                                                                                                                                                                    |
| 0008 | `0008_drop_v2_lens.sql`                  | drop v2 4 张镜片维度表                                                                                                                                                                                                             |
| 0009 | `0009_v3_lens_schema.sql`                | 单表 `lens_skus`（denormalized）                                                                                                                                                                                                   |
| 0010 | `0010_v3_seed_lens.sql`                  | v3 lens 种子                                                                                                                                                                                                                       |
| 0011 | `0011_rename_inhouse_to_standard.sql`    | inhouse 品牌改名                                                                                                                                                                                                                   |
| 0012 | `0012_create_suppliers.sql`              | suppliers 表 + supplier_id FK                                                                                                                                                                                                      |
| 0013 | `0013_seed_suppliers.sql`                | suppliers 种子 + 回填 lens_skus.supplier_id                                                                                                                                                                                        |
| 0014 | `0014_seed_initial_products.sql`         | 6 件商品 + 48 颜色变体种子                                                                                                                                                                                                         |
| 0015 | `0015_color_image_slots.sql`             | product_colors 加 hero/front/angle/side/folded 5 槽位                                                                                                                                                                              |
| 0016 | `0016_home_banners.sql`                  | home_banners 表                                                                                                                                                                                                                    |
| 0017 | `0017_banner_text.sql`                   | banners 加 eyebrow/title/sub/subtitle 字段                                                                                                                                                                                         |
| 0018 | `0018_lens_category_flags.sql`           | products 加 supports_reader/single_vision/non_prescription                                                                                                                                                                         |
| 0019 | `0019_per_color_imagery.sql`             | hero/tryon 从 products 移到 product_colors                                                                                                                                                                                         |
| 0020 | `0020_color_images_array.sql`            | 5 个 url 列合并成 `images_json` 数组                                                                                                                                                                                               |
| 0021 | `0021_user_facing_text_i18n.sql`         | products / product_colors / home_banners 双语字段 → 10-lang JSON                                                                                                                                                                   |
| 0022 | `0022_seed_classic_style.sql`            | 给一件商品打 'classic' style 标签                                                                                                                                                                                                  |
| 0023 | `0023_lens_colors_consolidation.sql`     | **lens_skus.color → colors_json**（多色 SKU）                                                                                                                                                                                      |
| 0024 | `0024_lens_skus_supplier_id_restore.sql` | 恢复 0023 表 rebuild 时丢失的 supplier_id                                                                                                                                                                                          |
| 0025 | `0025_suppliers_extend_kind.sql`         | suppliers.kind 加值                                                                                                                                                                                                                |
| 0026 | `0026_admin_audit_log.sql`               | admin 审计日志表                                                                                                                                                                                                                   |
| 0027 | `0027_admin_api_tokens.sql`              | admin API token 表                                                                                                                                                                                                                 |
| 0028 | `0028_multivalue_category_style.sql`     | products.category / style 多值（JSON 数组）                                                                                                                                                                                        |
| 0029 | `0029_align_shipments_status.sql`        | shipments.status enum 对齐                                                                                                                                                                                                         |
| 0030 | `0030_align_brand_ids.sql`               | lens_brands ID 改名（essilor→kammy 等）                                                                                                                                                                                            |
| 0031 | `0031_archive_placeholder_products.sql`  | 占位 product 归档 + 回填 lool-0001 categories                                                                                                                                                                                      |
| 0032 | `0032_restore_banner_copy.sql`           | 恢复 banner eyebrow/title/sub 文案                                                                                                                                                                                                 |
| 0033 | `0033_drop_lens_supplier_catalog.sql`    | **drop `lens_supplier_catalog` + `lens_option_supplier_mapping`**（明月 xlsx 镜像与 priority + match_rule_json mapping，过度设计未接入）                                                                                           |
| 0034 | `0034_lens_skus_supplier_costs_json.sql` | **lens_skus 三列 (cost_cny_cents / supplier_id / supplier_sku) → 单 `supplier_costs_json` JSON 列**，多供应商成本 + 内部 SKU code 合并                                                                                             |
| 0035 | `0035_lens_domain_i18n_json.sql`         | **lens 域 i18n 全部迁到 10-lang JSON**：lens_brands.{name,description}\_zh/en → \_json；lens_skus.{display_name,description}\_zh/en → \_json；lens_addons.{label,description}\_zh/en → \_json                                      |
| 0036 | `0036_split_production_suppliers.sql`    | **拆生产供应商表 + products 加 supplier_costs_json**：从 `suppliers` 把 lens 行迁到新表 `lens_suppliers`、frame 行迁到 `frame_suppliers`；`products` drop `supplier_id` / `supplier_sku`，加 `supplier_costs_json`（多供应商成本） |
| 0075 | `0075_admin_api_token_scope.sql`         | `admin_api_tokens` 增加 `scope`（`read` / `write`），用于给 LoolOS / readonly MCP 发只读 token；旧 token 默认 `write`                                                                                                                |

---

## 关键设计决定

### 1. 多语言文案：`*_json` 单列

替代 `name_zh / name_en / name_ja / name_ko ...` 多列方案。

- 一个 JSON map：`{"zh":"…","en":"…","ja":"…",...}`
- 强制至少有 `en`；其他 9 种可选，缺失由前端 `pickLang()` fallback 到 en
- 改语言不需要 `ALTER TABLE`；改字段名不需要乘 10
- 适用 10 种支持语言：`en / zh / ja / ko / es / fr / de / it / pt / ar`

### 2. 镜片颜色：`colors_json` 数组（migration 0023）

每个 lens SKU 一行；`colors_json` 是它支持的所有颜色（JSON 数组）。

- `colors_json IS NULL` → 单色/默认色，前端不显示选色 UI
- `colors_json = '["amber","dark-gray"]'` → 用户必须从中选一个
- 用户选中的颜色冻结到 `order_items.lens_color_snapshot`
- **lens 颜色 × frame 颜色完全独立**：玳瑁镜架 + 琥珀镜片是合法组合

### 3. 价格 min-delta 算法

每个 `lens_sku` 在 `retail_cents` 字段记录最终售价。
Wizard 选 brand → category → index 时显示的"+$X" 是当前候选集里最低 retail 与起步 retail 的差。
**没有公式表，没有按步定价表**，全部由 admin 在 SKU 级别一行行设。

### 4. 镜架颜色与镜片颜色独立

```
order_items 一行 = (product_id × frame_color_id × lens_sku_id × lens_color_snapshot × qty)
                                ↑                              ↑
                           frame 维度                     lens 维度（独立）
```

### 5. 软删除 + 归档表

- 业务表用 `archived_at INTEGER NULL` 软删除（products / prescriptions）
- 老 schema 整表归档：v1 → `_v1` 后缀 RENAME，0005 完成；v2/v3 长期稳定后由 0070 全部 DROP

### 6. 时间戳 + 金额单位

- 时间戳 `INTEGER` 毫秒，DEFAULT `unixepoch() * 1000`（避免秒/毫秒混用）
- 金额 `INTEGER` cents（避免浮点）
- USD 用 `*_cents` 后缀；CNY 用 `*_cny_cents` 后缀（成本追踪 / 毛利计算）

---

## 当前已 seed 数据快照

| 表                | 行数 | 说明                                                                                                   |
| ----------------- | ---- | ------------------------------------------------------------------------------------------------------ |
| `products`        | 7    | 6 件设计稿商品 + 1 个测试商品                                                                          |
| `product_colors`  | 48   | 平均每商品 6.9 个颜色变体（有些产品共享 8 色调色板）                                                   |
| `home_banners`    | 4    | 4 个首页 banner 槽位                                                                                   |
| `lens_brands`     | 6    | inhouse / mingyue / kammy / zeiss / conant / hanchuang                                                 |
| `lens_skus`       | 25   | 覆盖 single-vision / progressive / reading / 各折射率 / blue-light / photochromic；含多供应商成本 JSON |
| `lens_addons`     | 6    | AR / 防蓝光 / UV / 抗刮 / 棱镜 / 美薄                                                                  |
| `lens_suppliers`  | 3    | mingyue / zeiss-china / essilor-china（migration 0036）                                                |
| `frame_suppliers` | 2    | shenzhen-titanium / wenzhou-acetate（migration 0036）                                                  |
| `suppliers`       | 0    | payment / logistics（生产类已拆出）                                                                    |
| `admin_users`     | 1    | bootstrap admin                                                                                        |

---

## 未来规划（pending migrations）

### 待办：lens 域 i18n 迁移到 10-lang JSON

`products` / `product_colors` / `home_banners` 已通过 migration 0021 从 `*_zh / *_en` 迁到 10-lang JSON。
**镜片域和其它若干表仍是 zh / en 双列**，需要后续 migration 升级：

| 表                | 当前字段（待迁）                     | 目标字段                                           |
| ----------------- | ------------------------------------ | -------------------------------------------------- |
| `shipment_events` | `status_text_zh`, `status_text_en`   | `status_text_json`                                 |
| `order_items`     | `product_name_zh`, `product_name_en` | `product_name_json`（订单快照，可保留 zh+en 占位） |
| `prescriptions`   | `label_zh`, `label_en`               | 用户私有 label，可保留双列或转 JSON 二选一         |

> 镜片域 (`lens_brands` / `lens_skus` / `lens_addons`) 已通过 migration 0035 全部迁完。

按 0021 的方式：`ADD COLUMN _json TEXT → UPDATE _json = json_object('zh', _zh, 'en', _en) → DROP COLUMN _zh, _en`。
后续翻译 ja/ko/es/fr/de/it/pt/ar 内容由 admin 或 LLM 翻译 pipeline 补齐。

### 其他待办

- `0025_*` lens 域 i18n（见上）
- 多供应商履约自动化：`order_items` 加列指向 `lens_skus.supplier_costs_json` 里的某个 supplier key（下单时按 cost 最低 active 行自选 + admin 手动覆盖）。下单后 `fulfillment_supplier_sku` 字段才被填上。
- 用户账户表（passwordless 之外的 saved address / wishlist 持久化）
- 折扣码 + 推荐计划
- A/B 测试 / 实验配置表
- products / product_colors / home_banners 实际 seed 数据补齐 8 种非 zh/en 语言（当前只 zh+en 填了内容）
