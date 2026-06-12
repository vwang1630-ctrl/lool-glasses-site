# 镜片表设计 + 逐步加价模型

> 本文聚焦"镜片域"——`lens_brands` / `lens_skus` / `lens_addons` 三张表怎么相互配合、wizard 如何用它们算出 "+$X" 加价提示。完整 schema 见 [`docs/schema.md`](./schema.md)。

---

## 设计原则

- **一片镜片 = 一行 `lens_skus`**。Admin 加镜片 = `INSERT 1 行`。规格（品牌/类目/折射率/颜色集）和零售价都在那一行。
- **逐步加价是前端算出来的**：用 `min(retail)` 在候选集合上比一下，自然得到每个选项的 "+$delta"。后端不存"加价表"或公式。
- **后端只负责存数据**：admin 填什么，wizard 显示什么。

---

## 表清单（3 张活跃）

| 表            | 行数（remote） | 用途                                                                     |
| ------------- | -------------- | ------------------------------------------------------------------------ |
| `lens_brands` | 6              | 品牌字典（logo / 描述 / 阶层标签）                                       |
| `lens_skus`   | 25             | **核心**：每行 = 一片可下单镜片，含 brand + retail + 多供应商成本 JSON   |
| `lens_addons` | 6              | 涂层 / 加工服务（AR / 防蓝光 / UV / 棱镜 / 美薄）—— 与镜片正交，多选累加 |

> 此前的 `lens_supplier_catalog`（明月 xlsx 镜像，158 行从未接入逻辑）和 `lens_option_supplier_mapping`（priority + match_rule_json，过度设计）已在 migration 0033 删除。
> 多供应商成本现在通过 `lens_skus.supplier_costs_json` 一列承载（migration 0034），不再单独建表。详见下文第 2 节"价格"小段。

---

## 1. `lens_brands` — 品牌字典

```sql
CREATE TABLE lens_brands (
  id              TEXT PRIMARY KEY,                          -- 'inhouse' | 'mingyue' | 'kammy' | 'zeiss' | 'conant' | ...
  name_json        TEXT NOT NULL,                            -- 10-lang map（migration 0035）
  description_json TEXT,                                     -- 10-lang map / NULL
  hero_img_url    TEXT,                                      -- 品牌 logo / banner（R2 URL）
  tier            TEXT CHECK (tier IN ('budget','mainstream','premium','luxury')),
  active          INTEGER NOT NULL DEFAULT 1,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at      INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
```

为什么独立成表：品牌有 logo / 描述 / 阶层等元数据，每个 sku 重复存浪费空间且改 logo 要全表 UPDATE。

---

## 2. `lens_skus` — 核心表

> ⚠️ 当前 schema 见 migration `0043_lens_skus_wizard_alignment.sql`，对齐过程与
> 决策见 [`lens-skus-redesign.md`](./lens-skus-redesign.md) 与
> [`lens-wizard-schema-gap.md`](./lens-wizard-schema-gap.md)。

```sql
CREATE TABLE lens_skus (
  id                      TEXT PRIMARY KEY,
  brand_id                TEXT NOT NULL REFERENCES lens_brands(id),
  brand_line              TEXT,                                   -- 'Crizal' / 'Transitions' / NULL

  -- wizard 过滤维度（决定"是哪一片镜片"）
  prescription_type       TEXT NOT NULL CHECK (prescription_type IN
                            ('single-vision','progressive','reading','non-prescription')),
  base_function           TEXT NOT NULL CHECK (base_function IN
                            ('clear','blue','photo','driving','tinted','polarized')),
  function_variant        TEXT CHECK (function_variant IS NULL OR function_variant IN
                            ('base','blueUpgrade')),               -- 仅 base_function='photo'
  refractive_index        REAL NOT NULL,                          -- 1.56 / 1.61 / 1.67 / 1.74
  progressive_design      TEXT CHECK (progressive_design IS NULL OR progressive_design IN
                            ('standard','short')),                 -- 仅 progressive
  progressive_view_area   TEXT CHECK (progressive_view_area IS NULL OR progressive_view_area IN
                            ('standard','broader')),               -- 仅 progressive

  lens_colors_json        TEXT,                                   -- 染色/变色可选颜色；NULL = 无 picker

  retail_cents            INTEGER NOT NULL,                       -- USD cents — 用户支付的价
  supplier_costs_json     TEXT,                                   -- 多供应商成本 + 内部 SKU code

  display_name_json       TEXT,                                   -- 10-lang map；NULL → 前端自动拼接
  description_json        TEXT,
  hero_img_url            TEXT,
  recommended             INTEGER NOT NULL DEFAULT 0,

  sph_min, sph_max        REAL,                                   -- 度数范围，wizard gray-out 用
  cyl_min, cyl_max        REAL,
  add_min, add_max        REAL,

  active                  INTEGER NOT NULL DEFAULT 1,
  sort_order              INTEGER NOT NULL DEFAULT 0,
  created_at, updated_at  INTEGER NOT NULL DEFAULT (unixepoch() * 1000),

  UNIQUE (brand_id, brand_line, prescription_type, refractive_index,
          base_function, function_variant, progressive_design, progressive_view_area)
);

CREATE INDEX idx_lens_skus_wizard
  ON lens_skus(prescription_type, base_function, refractive_index,
               progressive_design, progressive_view_area, active);
CREATE INDEX idx_lens_skus_brand_active ON lens_skus(brand_id, active);
```

### 价格：`retail_cents` + `supplier_costs_json`

`retail_cents` 是给用户的 USD 价 —— 跟供应商无关，由我们决定卖多少。

`supplier_costs_json` 是这片镜片**在不同供应商处的进货成本与该供应商内部 SKU 编码**，shape：

```jsonc
{
  "mingyue": { "cost_cny_cents": 4400, "supplier_sku_code": "60AS" },
  "zeiss-china": { "cost_cny_cents": 12000, "supplier_sku_code": null },
}
```

- key 是 `suppliers.id`
- 同一片镜片可挂多家供应商（A 供 -2~+2 度数，B 供高度数兜底；或单纯比价取最低）
- `cost_cny_cents` / `supplier_sku_code` 都允许 NULL —— 表示"知道这家能供，但成本/编码还没填"
- 履约时（**未实装**）默认按 `cost` 最低的 active 行选 supplier；admin 后续可在订单详情手动覆盖

为什么不另开 `lens_supplier_skus` 关联表：每片镜片实际挂的供应商数量是个位数，JSON 列读起来一行就是全部，不用 JOIN，也不用维护 FK 完整性。同样的"低基数 1-N JSON"模式在本仓库已用于 `colors_json`、`addons_json`、`applies_to_categories_json` 等。

---

## 3. `lens_addons` — 涂层 / 加工服务

涂层是**镜片之上的多选叠加**，与镜片正交。每选一个 addon 加一笔。

```sql
CREATE TABLE lens_addons (
  id                          TEXT PRIMARY KEY,
  kind                        TEXT NOT NULL,                   -- 'coating' | 'service' | 'thinning' | ...
  retail_cents                INTEGER NOT NULL,
  cost_cny_cents              INTEGER,                          -- 单值 cost；目前 addons 没有"多供应商成本"诉求
  applies_to_kinds_json       TEXT,                             -- 限定 prescription_type
  applies_to_categories_json  TEXT,                             -- 限定 category
  label_json                  TEXT NOT NULL,                   -- 10-lang map（migration 0035）
  description_json            TEXT,
  active, sort_order
);
```

为什么独立表：

- 多选累加 —— 用户可选 0~N 个，每个独立加价
- 跨品牌共享 —— AR 涂层不分品牌
- 塞进 `lens_skus` 会爆笛卡尔积（25 SKU × 2^6 addons = 1600 行）

---

## Wizard 7 步流程

wizard 是 1:1 复刻自 upstream 设计稿的 7 步流程（`LensFlowWizard.tsx`）。完整 7 步，
按光学类型**动态跳过**没有对应 SKU 的步骤 —— 渐进 7 步、单光/老花 6 步、平光 4 步。

| Step | 动作            | SKU 维度                             |
| ---- | --------------- | ------------------------------------ |
| 1    | 光学类型        | `prescription_type`                  |
| 2    | 处方（度数/PD） | 订单参数，不进 SKU                   |
| 3    | 折射率          | `refractive_index`                   |
| 4    | 镜片功能        | `base_function` + `function_variant` |
| 5    | 涂层（多选）    | `lens_addons`，订单参数              |
| 6    | 视野（仅渐进）  | `progressive_view_area`              |
| 7    | 确认            | —                                    |

候选 SKU 集合在 wizard 打开时一次性从 `GET /api/lens/skus` 拉到，后续每步全在前端
filter；某步在库选项 ≤1 时整步剔除并自动选中唯一选项。详见
[`lens-wizard-schema-gap.md`](./lens-wizard-schema-gap.md)。

---

## `GET /api/lens/skus`（公开端点）

返回完整 catalog。**不暴露** `supplier_costs_json`（admin/margin 内部数据）。

```jsonc
{
  "brands": [
    { "id": "inhouse", "name": { "zh": "...", "en": "..." }, "tier": "budget", "logo": "...", ... },
    ...
  ],
  "skus": [
    {
      "id": "inhouse-sv-clear-1.56",
      "brandId": "inhouse",
      "brandLine": null,
      "prescriptionType": "single-vision",
      "baseFunction": "clear",
      "functionVariant": null,              // base/blueUpgrade（仅 photo）| null
      "refractiveIndex": 1.56,
      "progressiveDesign": null,            // standard/short（仅 progressive）| null
      "progressiveViewArea": null,          // standard/broader（仅 progressive）| null
      "lensColors": null,                   // [{id,label,hex}] | null
      "retailCents": 500,
      "displayName": { "zh": null, "en": null },
      "recommended": true,
      "rxRange": { "sphMin": null, ... }
    },
    ...
  ],
  "addons": [
    { "id": "anti-reflective", "retailCents": 495, "label": { ... } }
  ]
}
```

---

## 前端 min-delta 加价算法

每个 step 的某个候选 value 显示 `+$delta` 或 `FREE`：

```
delta(value) = min(retail | 选这个分支后的候选集合) - min(retail | 当前候选集合)
```

不需要服务端预算价。代码见 `src/components/product/LensFlowWizard.tsx` 里按已选维度
逐步过滤候选 SKU 的 `useMemo`（`visibleFunctionCards` / `visibleIndexes` /
`visibleViewAreas` 等）。

---

## Admin 工作流

### 加一片新镜片

1. 后台「镜片 SKU」→「+ 新建」 → 填规格（id / brand / prescription_type / category / refractive_index / retail USD）→ 保存
2. 跳到详情页，在「供应商成本」分区点「＋ 添加供应商」 → 选 supplier → 填 CNY 成本 + 内部 SKU code → 保存
3. （可选）补 `display_name_*`、`description_*`、`colors_json`、度数范围

### 价格调整

| 场景              | 操作                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| 单条 sku 调零售价 | 详情页改「售价 (USD)」 → 保存                                                                     |
| 全 brand 涨价 5%  | 直接 SQL：`UPDATE lens_skus SET retail_cents = ROUND(retail_cents * 1.05) WHERE brand_id = '...'` |
| 改某家供应商成本  | 详情页「供应商成本」对应行改 cost → 保存                                                          |
| 加挂新供应商      | 详情页「+ 添加供应商」                                                                            |
| 下架 sku          | 详情页「停用」                                                                                    |

每条操作影响范围都在一两行 sku 之内，admin 可预判。

---

## 下单 snapshot（履约角度）

`order_items` 写入时把 `lens_skus` 关键字段冻结，admin 后续改 SKU 不影响历史订单：

```
lens_option_id              -- = lens_skus.id（列名是 v2 残留，未改名）
lens_category_snapshot      -- 'blue-light'
lens_index_snapshot         -- '1.67'
lens_color_snapshot         -- 用户选的 colors_json 里的某项
lens_retail_cents_snapshot  -- 下单时刻的 USD 售价
addons_json                 -- 多选 addon 快照
unit_lens_cents             -- 镜片小计
unit_addons_cents           -- addon 小计
fulfillment_supplier_sku    -- 文本快照（履约自动化未实装；填入时机见下方"待迁项"）
```

---

## 待迁项

- **多供应商履约自动化**：下单时根据 `lens_skus.supplier_costs_json` 选 cost 最低的 active supplier，记录到 `order_items` 的某个新字段（譬如 `fulfillment_supplier_id`），把 `fulfillment_supplier_sku` 填入对应的 `supplier_sku_code` 快照。Admin 在订单详情页可手动覆盖。

---

## 相关文档

- [`docs/schema.md`](./schema.md) — 全表 schema 总览
- `migrations/0033_drop_lens_supplier_catalog.sql` — 删 catalog + mapping
- `migrations/0034_lens_skus_supplier_costs_json.sql` — 多供应商成本合并入 JSON 列
- `migrations/0035_lens_domain_i18n_json.sql` — lens 域三表 _\_zh/\_en 全部并入 _\_json 10-lang 列
