# 镜片 Wizard ↔ DB Schema 差异与对齐计划

> **背景**：2026-05-19，`LensFlowWizard.tsx` 已 1:1 复刻 upstream `spectacle-style`
> 设计稿（7 步 Zeelool-spec 流程），目前跑组件内置 **mock 数据**。
> 要把 wizard 接到 `/api/lens/skus` 真实数据之前，必须先消除 wizard 的过滤维度与
> `lens_skus` schema 之间的差异。
>
> 相关文档：[`lens-pricing-model.md`](./lens-pricing-model.md) · [`schema.md`](./schema.md)

---

## 核心结论

**对不上。** 这是两套不同的镜片模型：

- **wizard** 来自 upstream「1:1 Zeelool spec」设计稿 —— 7 步：光学类型 / 子类型 /
  镜片功能 / 涂层 / 折射率 / 视野 / 处方。
- **DB `lens_skus`** 按 [`lens-pricing-model.md`](./lens-pricing-model.md) 设计 ——
  而那份文档描述的还是个 **5 步** wizard。

→ 目前**文档、数据库、wizard 三者各不一致**，必须先统一成一套模型。

用户已确认方向：**DB 按 wizard 的 7 步模型存数据**（每片镜片按 7 步保存），
wizard 的步骤按数据库实际数据**动态跳过**（某步无该类镜片就跳过 —— 渐进 7 步、
平光 4 步都是跳出来的结果）。

---

## 差异对照表

| Wizard 维度（upstream 设计稿）                                   | DB `lens_skus` 对应列                                                                    | 对得上?                                                                                                |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 光学类型 `category`：single / progressive / reading / plano      | `prescription_type`                                                                      | ✅ 基本对应（plano = non-prescription），命名待统一                                                    |
| 老花细分 `readingReady` / `readingCustom`（成品 / 定制）         | 无                                                                                       | ❌ DB 的 `prescription_type` 只有一个 `reading`                                                        |
| 单光细分 `visionType`：看远 / 看近                               | 无                                                                                       | ❌ DB 无此列                                                                                           |
| 渐进细分 `progressiveDesign`：标准 / 短走廊                      | 无（`progressive_tier` 语义是 standard/premium，≠ standard/short）                       | ❌                                                                                                     |
| 渐进 `viewArea`：标准 / 更宽视野                                 | 无                                                                                       | ❌ DB 无此列                                                                                           |
| 镜片功能 `lensFunction`：透明 / 蓝光 / 变色 / 驾驶 / 染色 / 偏光 | `category`（standard / blue-light / photochromic / driving / color-tinted / polarized…） | ⚠️ 概念对应，但命名与取值集不同；DB 还多出 transitions / classic-progressive / photochromic-blue-combo |
| 变色子款 `photo` variants：基础 / 蓝光升级                       | 半映射到 DB 的 photochromic vs photochromic-blue-combo                                   | ⚠️                                                                                                     |
| 镜片颜色（染色 8 色 / 变色 2 色）                                | `colors_json`（每 SKU 一个颜色数组）                                                     | ⚠️ 概念对应，但 wizard 里是硬编码 mock 色                                                              |
| 折射率 `index`：1.56 / 1.61 / 1.67 / 1.74                        | `refractive_index` REAL：1.50 / 1.57 / 1.61 / 1.67 / 1.71 / 1.74                         | ❌ **取值对不上**：wizard 是 1.56、DB 是 1.57；wizard 无 1.50 / 1.71                                   |
| 涂层 `coatings`：多选（AR / 疏水…）                              | `lens_addons` 表                                                                         | ✅ 结构对应                                                                                            |
| **（wizard 无品牌步骤）**                                        | `lens_brands` + `lens_skus.brand_id`（每片镜片必属一品牌）                               | ❌ wizard 不选品牌，DB 却以品牌为核心维度                                                              |
| `is_premium_material`                                            | wizard 无对应                                                                            | ⚠️                                                                                                     |
| 度数范围 sph/cyl/add                                             | `lens_skus` 的 sph/cyl/add min/max 列                                                    | ✅                                                                                                     |

---

## 待解决项（按顺序逐个处理）

> 处理约定：每解决一项，把标题的 `[ ]` 改成 `[x]`，并在该项下记录**最终决策**与
> **实际改动**（migration 号 / 文件 / commit）。决策类的项要先定方案再动代码。

### [x] 1. 品牌（brand）结构冲突

wizard 完全没有品牌步骤；DB 每片 `lens_skus` 必挂 `brand_id`，且有独立 `lens_brands` 表。

**决策（2026-05-19）**：品牌降为 **admin 内部字段**，用户不可见。wizard 保持与设计稿
1:1（无品牌步骤）。`lens_brands` / `lens_skus.brand_id` schema 不变，仅作后台 / 履约
用途；下单时由系统按规则（如成本最低）选定品牌。

**影响**：schema 无需为品牌改动；`/api/lens/skus`（#9）不把 brand 作为暴露给 wizard 的
过滤维度；wizard 接 API（#11）时不按 brand 过滤。

### [x] 2. 折射率取值统一

wizard：1.56 / 1.61 / 1.67 / 1.74。DB：1.50 / 1.57 / 1.61 / 1.67 / 1.71 / 1.74。

**决策（2026-05-19）**：权威折射率取值集 = wizard 的 4 档 **1.56 / 1.61 / 1.67 / 1.74**。

**影响**：DB 数据要调整 —— 现有 `refractive_index=1.57` 的 SKU 改为 1.56；`1.50` /
`1.71` 的 SKU 并入相邻档或下架（在 #6 migration 处理）。wizard 的 `INDEX_OPTIONS` /
`INDEX_META` 已是这 4 档，无需改。

### [x] 3. 镜片功能（lensFunction）↔ `category` 枚举对齐

wizard `lensFunction`：clear / blue / photo（+variants）/ driving / tinted / polarized。
DB `category`：standard / blue-light / photochromic / photochromic-blue-combo /
transitions / driving / color-tinted / polarized / classic-progressive / frame-only。

**决策（2026-05-19）**：以 wizard 的 **6 个功能为权威 `category` 枚举** ——
`clear / blue / photo / driving / tinted / polarized`。

**影响**：

- photo 的 `base` / `blueUpgrade` 作为子字段（lens-function variant），不进 `category` 枚举本身。
- DB 现有值并轨：standard→clear、blue-light→blue、photochromic→photo、
  photochromic-blue-combo→photo（blueUpgrade variant）、transitions→photo、color-tinted→tinted。
- 去掉 `classic-progressive`（它属 `prescription_type=progressive`，不是镜片功能）。
- `frame-only` 是下单模式不是镜片功能，单独处理。
- migration（#6）改 `category` 的 CHECK 约束并迁移现有行。

### [x] 4. 光学类型（prescription_type）+ 老花细分对齐

wizard 把 `reading` 拆成 `readingReady`（成品）/ `readingCustom`（定制）。

**决策（2026-05-19）**：`lens_skus` **不需要**为「成品 / 定制老花」加任何列；
`prescription_type` 保留单个 `reading`。理由：

1. 镜框（`products`）已有「是否支持成品老花镜」的标志位（`supports_reader`）——
   一副镜框能不能做成品老花，由镜框侧决定。
2. 镜片 SKU 与「定制 / 成品」无关 —— 同一片 `lens_skus` 两种都能用。
3. 「成品 vs 定制」只体现在**订单**：差别仅是处方参数填几个 —— 成品只有老花
   度数（ADD）有值、其余为 0；定制是完整处方。从 schema 设计看两者无区别。

**影响**：wizard 的 `readingReady` / `readingCustom` 是同一 `reading` 类型的两种
**处方填写方式**，不是 SKU 维度。`plano` ↔ `non-prescription` 命名在 #6 统一。
order_items 可选地记一个 ready/custom 标记，或直接由处方数据推断。

### [x] 5. 单光 / 渐进子维度落库

wizard 子维度：`visionType`（看远/看近）、`progressiveDesign`（标准/短走廊）、
`viewArea`（标准/更宽视野）。

**决策（2026-05-19，所有者授权 Claude 设计）**：

- **`visionType` 看远 / 看近 → 订单级参数，不进 `lens_skus`。** 单光镜是同一片镜片，
  看远 / 看近只取决于处方填的度数（同 #4 老花逻辑）。
- **`progressiveDesign` 标准 / 短走廊 → `lens_skus` 维度。** 短走廊是不同的镜片光学
  设计、属不同商品。#6 加列 `progressive_design`（`standard` | `short`，仅
  `prescription_type=progressive` 时有值）。
- **`viewArea` 标准 / 更宽 → `lens_skus` 维度，复用现有 `progressive_tier` 列。**
  现有 `progressive_tier`（standard/premium）语义即「视野宽窄」（premium = 更宽
  清晰区）。#6 把它改名 `progressive_view_area`，值 `standard` / `broader`，与
  wizard 术语对齐（CLAUDE.md：概念命名一致）。

**影响**：一个渐进 SKU 由 `progressive_design` × `progressive_view_area` 两维确定
（2×2 = 4 个渐进变体 / 每 brand×function×index）。#6 migration 实现。

### [x] 6. `lens_skus` migration

**完成（2026-05-19）**：`migrations/0043_lens_skus_wizard_alignment.sql`，已应用到
local（语法验证）+ remote 生产。详见 [`lens-skus-redesign.md`](./lens-skus-redesign.md)。

- `base_function` → clear/blue/photo/driving/tinted/polarized（photochromic→photo、
  blue-light-absorbing→blue）。
- 新增 `function_variant`（base/blueUpgrade，仅 photo）；旧 photo 行默认 `base`。
- `refractive_index`：1.57 → 1.56（11 行）。
- `progressive_tier` 改名 `progressive_view_area`（premium→broader）。
- 新增 `progressive_design`（standard/short，仅渐进）；旧渐进行默认 `standard`。
- 重建 UNIQUE 约束 + wizard 复合索引。
- **验证**：41 行全保留，无 UNIQUE 碰撞，变换值全合法。

### [x] 7. 镜片颜色来源

**完成（2026-05-19）**：作为 #11 的一部分 —— 颜色子选择器改成从匹配 SKU 的
`lens_colors_json` 读取，不再用硬编码 mock 色。

### [x] 8. 涂层 ↔ `lens_addons` 映射

**完成（2026-05-19）**：作为 #11 的一部分 —— 涂层步骤改用 API `addons[]`
（label / 描述 / 价格取真实值，icon 沿用设计稿）。注意：wizard 旧静态涂层 id
（`ar/hydro/…`）与 DB `lens_addons` id（`anti-reflective/…`）是两套，已以 API 为准、
并在 catalog 加载后清理掉残留的旧 id。

### [x] 9. `/api/lens/skus` 响应 shape 更新

**完成（2026-05-19）**：migration 改了列，所有读 `lens_skus` 的代码同步更新 ——
`/api/lens/skus`、`/api/catalog`、`/api/orders` 的 row 类型 / SELECT / 响应字段都换成
新列（`functionVariant` / `progressiveDesign` / `progressiveViewArea`，base_function 新
6 值）。这是 migration 的连带必修项（旧代码 SELECT 已删除的 `progressive_tier` 会 500）。

### [x] 10. admin 镜片 SKU 表单更新

**完成（2026-05-19）**：`lens-skus.new` / `lens-skus.$id` / `lens-skus.index` 三个 admin
页面同步 —— base_function 下拉换成新 6 值，折射率换成 1.56/1.61/1.67/1.74，「渐进档位」
单选拆成「渐进设计」+「渐进视野」两个选择器，列表页标签同步。POST / PATCH 校验也已更新。
（同 #9，是 migration 的连带必修项。）

> 待补：`function_variant`（变色基础款/蓝光升级款）的 admin 录入控件还没加 ——
> 该列可空，不影响现有录入；做镜片颜色（#7）时一并补。

### [x] 11. wizard 接真实 API + 7 步动态跳过

**完成（2026-05-19）**：wizard 打开时 fetch `/api/lens/skus`（loading/ready/error 三态），
每步选项 + 价格由真实 active SKU 驱动；某步在库选项 ≤1 时该步从计划剔除并自动选中
唯一选项 —— plano 4 步 / 单光·老花 6 步 / 渐进 7 步都是数据自然跳出来的结果。设计稿的
展示元数据（label / 描述 / icon）保留作呈现层，API 只决定「有货」与价格。

> 已知偏差：SKU 是「整片一个零售价」，无法严格按轴拆分加价；各轴卡片显示 best-effort
> delta，但订单实付额只认命中 SKU 的真实零售 delta。`progressiveDesign`（标准/短走廊）
> 在 1:1 UI 里没有渲染成步骤，只作默认值参与过滤（真实数据目前也只有 standard）。

### [x] 12. PDP `onComplete` 用真实 selection

**完成（2026-05-19）**：`$lang/product.$slug.tsx` 的 `onComplete` 改用 wizard 返回的
真实 `Selection`；`CartContext` 的 `lens.type/index` 放宽为 string 以容纳真实取值。

### [x] 13. 更新 `docs/lens-pricing-model.md`

**完成（2026-05-19）**：把过时的 `lens_skus` schema、「5 步 wizard」、API shape 同步成
当前模型（migration 0043 后），并指向 [`lens-skus-redesign.md`](./lens-skus-redesign.md)。

---

## 备注

- **13 项全部完成（2026-05-19）。** wizard 已从 mock 切到真实 `/api/lens/skus`，
  migration 0043 已上生产，相关 API / admin 代码同步完毕。
- 后续遗留（非本清单范围）：`function_variant` 的 admin 录入控件；按轴精确加价
  （当前 SKU 是整片一价，wizard 显示 best-effort delta）。
- 真实 SKU 数据目前稀疏（无 driving / polarized，渐进只有 standard）—— wizard 会
  动态跳过空步骤，属预期；要更丰富的流程需 admin 录入更多 SKU。
