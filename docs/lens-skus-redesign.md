# `lens_skus` 重新设计方案（草案）

> **状态**：草案，待所有者审阅后再动手。
> **目的**：把 `lens_skus` 表对齐已 1:1 复刻的 7 步镜片 wizard。
> **依据**：决策见 [`lens-wizard-schema-gap.md`](./lens-wizard-schema-gap.md) #1–#5。
> 本文是「我想怎么改」的说明；定稿后会据此写 migration（gap 清单 #6），
> 并更新 [`lens-pricing-model.md`](./lens-pricing-model.md)（已过时）。

---

## 一、背景：为什么要改

- wizard 现在是 upstream 设计稿的 1:1 复刻（7 步），跑组件内置 mock 数据。
- 要把它接到真实 `/api/lens/skus`，但 wizard 的选择维度跟现在的 `lens_skus`
  **对不上**：缺「短走廊」「视野宽窄」「变色子款」「驾驶」等维度，折射率取值也不同。
- 现状：`lens_skus` 41 行（29 active）。折射率全是 **1.57**（wizard 要 1.56），
  `base_function` 没有 `driving`，渐进只有 5 行且 `progressive_tier` 只有 `standard`。

---

## 二、核心概念：什么进 `lens_skus`，什么不进

**一行 `lens_skus` = 一个可下单的镜片商品。** 它由「几个固定维度」唯一确定。
顾客在 wizard 里逐步选这些维度 → 系统筛出对应的 `lens_skus` 行 → 报价。

判断标准：**选不同的值，会不会变成"另一片镜片商品"（工厂做出来不一样、进货价不同）？**

| 进 `lens_skus`（镜片维度）                                  | 不进 `lens_skus`（订单参数）                     |
| ----------------------------------------------------------- | ------------------------------------------------ |
| 光学类型、镜片功能（+变色子款）、折射率、渐进设计、渐进视野 | 看远/看近、成品/定制老花、具体处方度数、涂层多选 |

> 订单参数为什么不进：它们不改变"选哪片镜片"。例如成品 vs 定制老花用的是
> 同一片镜片，区别只是处方填几个数（决策 #4）；看远 vs 看近的单光镜也是同一片，
> 区别在度数（#5）。涂层是镜片之上的多选叠加，单独由 `lens_addons` 表承载。

---

## 三、wizard 7 步 → 数据落在哪

wizard 的 7 个步骤（按 category 自动跳过部分 —— 渐进 7 步、单光/老花 6 步、平光 4 步）：

| 步骤       | wizard 选什么                                        | 落到哪                                                                    |
| ---------- | ---------------------------------------------------- | ------------------------------------------------------------------------- |
| 1 光学类型 | 单光 / 渐进 / 老花 / 平光                            | `lens_skus.prescription_type`                                             |
| 2 处方     | 上传或手填度数、PD；单光的看远/看近；老花的成品/定制 | **订单**（`order_items` 的处方字段）                                      |
| 3 折射率   | 1.56 / 1.61 / 1.67 / 1.74                            | `lens_skus.refractive_index`                                              |
| 4 镜片功能 | 透明/蓝光/变色/驾驶/染色/偏光（+变色子款 +颜色）     | `lens_skus.base_function` `function_variant`；颜色来自 `lens_colors_json` |
| 5 涂层     | AR / 疏水 … 多选                                     | **订单**（`lens_addons` 多选快照）                                        |
| 6 视野     | 标准 / 更宽（仅渐进）                                | `lens_skus.progressive_view_area`                                         |
| 7 确认     | —                                                    | summary，下单                                                             |

> 「短走廊 / 标准渐进」（`progressive_design`）不是独立步骤，是渐进流程里的一个
> 子选择，但它是镜片维度，仍落 `lens_skus`。

---

## 四、目标 `lens_skus` 结构

### 维度列（决定"是哪一片镜片"）

| 列                      | 改动       | 取值                                                     | 说明                                                                                              |
| ----------------------- | ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `brand_id`              | 不变       | → `lens_brands`                                          | 品牌；admin 内部，wizard 不展示（#1）                                                             |
| `brand_line`            | 不变       | 文本 / NULL                                              | 如 Crizal / Transitions                                                                           |
| `prescription_type`     | 不变       | single-vision / progressive / reading / non-prescription | wizard：single→single-vision，plano→non-prescription，成品+定制老花都→reading                     |
| `base_function`         | **改取值** | clear / blue / photo / driving / tinted / polarized      | 原 5 值 → 新 6 值。改名 `photochromic`→`photo`、`blue-light-absorbing`→`blue`；**新增 `driving`** |
| `function_variant`      | **新增列** | NULL / base / blueUpgrade                                | 仅 `base_function=photo` 有值：变色基础款 / 蓝光升级款                                            |
| `refractive_index`      | 数据迁移   | 1.56 / 1.61 / 1.67 / 1.74                                | 列不变；现有 `1.57` 的行改成 `1.56`                                                               |
| `progressive_design`    | **新增列** | NULL / standard / short                                  | 仅 `prescription_type=progressive` 有值：标准 / 短走廊                                            |
| `progressive_view_area` | **改名**   | NULL / standard / broader                                | 由 `progressive_tier` 改名；值 `premium`→`broader`；仅渐进有值                                    |

### 其他列（全部不变）

`lens_colors_json`（染色/变色可选颜色）、`retail_cents`、`supplier_costs_json`、
`display_name_json`、`description_json`、`hero_img_url`、`recommended`、
`sph/cyl/add_min/max`、`active`、`sort_order`、`created_at`、`updated_at`。

### 唯一约束（更新）

```
UNIQUE (brand_id, brand_line, prescription_type, refractive_index,
        base_function, function_variant, progressive_design, progressive_view_area)
```

---

## 五、migration 要做的事（gap 清单 #6）

1. `base_function`：改 CHECK 为新 6 值；迁移现有数据
   `photochromic→photo`、`blue-light-absorbing→blue`（`clear/tinted/polarized` 不变）。
2. 新增 `function_variant` 列（CHECK：NULL/base/blueUpgrade）；现有 `photo` 行默认 `base`。
3. `refractive_index`：现有 `1.57` 的 11 行 → `1.56`。
4. `progressive_tier` 改名 `progressive_view_area`；值 `premium→broader`（当前 0 行，无损）。
5. 新增 `progressive_design` 列（CHECK：NULL/standard/short）；现有渐进行默认 `standard`。
6. 重建 UNIQUE 约束。
7. SQLite 改列/改约束需「建新表→拷数据→换名」，会写成一个完整 migration 文件。

---

## 六、待确认 / 风险

- **平光（non-prescription）要不要折射率？** 平光镜无度数，wizard 平光只有 4 步、
  本就不问折射率。建议：平光行 `refractive_index` 存一个默认值（如 1.56）但 wizard 不展示该步。
- **`base_function` 取值命名**：按决策 #3 用 wizard 的 `photo`/`blue`。若想保留更直白的
  `photochromic`/`blue-light` 也可，wizard 侧加一层映射即可——请所有者定。
- **驾驶镜（driving）暂无数据**：列支持后，需 admin 录入 driving SKU 才会在 wizard 出现。
- **`function_variant` vs 独立 `base_function` 值**：本方案把变色子款做成子列；
  另一种做法是把 `blueUpgrade` 当成独立 `base_function` 值。本方案选子列（决策 #3）。
- 渐进维度变多后，一个渐进镜由 `progressive_design × progressive_view_area` = 4 个变体
  组合，admin 录入工作量上升——录入 UI（#10）要好好设计。
