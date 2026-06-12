# 竞品分析：Zeelool（zeelool.com）— 产品 / 镜片关系

> 调研于 2026-04-26，未登录公开页面（listing + PDP + lens-process wizard + 站点底部 SEO 分类）。
> 重点解构其"产品 / 颜色 / 镜片 / 处方"四层关系，作为 lool.work schema / admin / 前端流程的设计参考。

## TL;DR

Zeelool 的模型比我们当前 schema 复杂得多。核心差异：

| 维度               | lool.work 现状                        | Zeelool 实测                                                                                                                    |
| ------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 镜片功能类型       | 3（single / progressive / blue）      | **8**（Frame Only / Single-Vision / Progressive / Reading-Readers / Reading-Prescription / Non-Prescription / + 涂层叠加 6 种） |
| 涂层/特效          | 没有                                  | **可叠加**：Blue-Light / Photochromic / Driving / Color-Tint / Polarized                                                        |
| 商品级镜片支持标记 | 计划中（product_lens_options 白名单） | 商品级 `Progressive: Yes/No`（filter + spec 都暴露）                                                                            |
| 框型 spec          | 4–5 字段                              | **更多**：Rim 类型、Spring Hinge、Adjustable Nosepads、Frame Width、Bridge Fit、Lens Height、Weight                             |
| 处方录入           | 手动 / 上传（OCR 待做）/ measure-pd   | **3 种入口齐**：Scan（OCR）/ Fill（手动）/ Saved（登录 user 提取）                                                              |
| Prism              | 1 组（PV + Base）                     | **2 组/眼**（horizontal + vertical 各一）                                                                                       |
| Reading 简化版     | 没有                                  | **Readers**：只选 +1.00/+1.50/+2.00 magnification，不要求完整 SPH/CYL                                                           |
| SKU 颗粒           | productId（一个商品）                 | productId+颜色（每个颜色独立 SKU，如 `ZJGX955573-04`）                                                                          |

## 1. 商品 listing 维度（从 filter 侧栏 + 站点 SEO 分类）

Zeelool 的 product taxonomy 比 lool.work 更细：

**结构性属性**（决定商品本身）

- **Shape** (9): Square, Cat-Eye, Round, Rectangle, Butterfly, Aviator, Browline, Geometric, Oval
- **Material** (9): Acetate, Plastic, Metal, Titanium, TR90, Nylon, Wood, Mixed, Ultem
- **Rim type** (3): Full-Frame, Semi-Rimless, Rimless（lool.work 当前 schema 没有此字段）
- **Size** (5): Narrow, Medium, Wide, Extra Wide, Custom（在 lens_width / bridge / temple 之上的总体分类）
- **Color** (~21): Black, Tortoise, Red, Green, Blue, Pink, Grey, Brown, White, Clear, Yellow, Beige, Floral, Purple, Two-Tone, Multicolor, Gold, Silver, Pattern, Iridescent, Rose Gold

**适配性属性**（决定能配什么镜片）

- **Prescription support filter**（listing 直接可筛选）:
  - Single Vision
  - Reading Glasses
  - Non-Prescription
  - Progressive
  - Sunglasses Prescription
  - Sunglasses Non-prescription

> 这意味着 Zeelool 在商品层有"是否支持渐进 / 是否能做处方太阳镜"的标签字段，listing filter 直接 join 这些。lool.work 计划中的 `product_lens_options` 白名单就是干这事，方向一致。

**导购辅助属性**（不影响下单，影响推荐）

- **Face Shape**（7）: Round, Oval, Square, Diamond, Triangle, Heart-Shaped, Long
  - SEO 页面：`/best-glasses-for-round-face` 等
  - 实现可考虑 `face_shape_tags_json` 字段

## 2. 商品详情页（PDP）spec 字段

实测 PDP（`/goods-detail/ZJGX955573-04`）暴露的商品级字段：

| 字段                    | 示例值                                  | lool.work 是否已有                                                  |
| ----------------------- | --------------------------------------- | ------------------------------------------------------------------- |
| SKU                     | `ZJGX955573-04`                         | ✅ products.id（不带 `-NN` 后缀）                                   |
| Shape                   | Cat eye                                 | ✅ products.shape                                                   |
| Size                    | Medium                                  | ❌ 应加 `size_class` 或从 lens_width 推导                           |
| Material                | mixed                                   | ✅ products.material                                                |
| **Rim**                 | Full Rim                                | ❌ **缺字段** `rim_type`                                            |
| **Progressive**         | Yes                                     | ❌ **关键缺字段**（用 product_lens_options 白名单或单独 bool 字段） |
| **Spring Hinge**        | No                                      | ❌ 缺 `spring_hinge`                                                |
| **Adjustable Nosepads** | No                                      | ❌ 缺 `adjustable_nosepads`                                         |
| Weight                  | 18.8 g                                  | ✅ products.weight_g                                                |
| **Frame Width**         | 131 mm                                  | ❌ 缺 `frame_width_mm`（≠ lens_width）                              |
| **Bridge Fit**          | Universal Fit                           | ❌ 缺 `bridge_fit_class`（Universal/Asian/Low-Bridge）              |
| Lens Width              | 57 mm                                   | ✅ products.lens_width_mm                                           |
| **Lens Height**         | n/a 但有                                | ❌ 缺 `lens_height_mm`                                              |
| Bridge                  | 50 mm（推断从 size string `57-50-145`） | ✅ products.bridge_mm                                               |
| Temple                  | 145 mm（推断从 size string）            | ✅ products.temple_mm                                               |

> Zeelool 的 size 字符串 `57-50-145` 是行业标准格式 `lensWidth-bridge-temple`。我方 schema 已有这三个独立字段。

## 3. Lens 选择 wizard（`/lens-process?sku=...`）

进入这个 wizard 后是多步骤选购流。结构：

```
Step 1: Prescription Type (4 选 1)
  ├─ Single-Vision        (近 / 中 / 远三选一)
  ├─ Progressive          (近+中+远 一副)
  ├─ Reading Glasses
  │   ├─ Readers              ← 不要求完整处方，只选 magnification (+1.00 ~ +3.50)
  │   └─ Prescription Reading  ← 完整处方表单
  └─ Non-Prescription      (零度数)

Step 2: 处方录入 (除 Non-Prescription / Readers 外)
  How would you like to add your prescription?
  ├─ Scan Prescription    (上传图片 OCR 识别)
  ├─ Fill It Out          (手动输入)
  └─ Have a saved prescription?  (登录调用历史处方)

Step 3: Lens Type / 涂层叠加 (从 Non-Prescription 路径看到)
  ├─ Standard Eyeglass Lenses     $5    (基础)
  ├─ Blue-Light Blocking          $18 (-$2 sale)
  ├─ Photochromic                 (price varies)
  ├─ Driving Lenses               $50
  ├─ Color-Tinted                 $40
  └─ Polarized Sunglass Lenses    $40

Step 4 (推断未走完): Lens material / index
  应该有 1.50 / 1.56 / 1.61 / 1.67 / 1.74 折射率梯度
  + 抗反射涂层 (AR) / 防刮 / UV 保护 等增项
```

注意 Step 3 是**叠加性的**（不是与 Step 1 互斥）：你可以选了 Single-Vision 后还选 Blue-Light Blocking 涂层 ($18 加价)。我方现在的 lens_options 单一表搞不定这个叠加。

## 4. Prescription 表单实测字段

Manual fill 表单的 `<input>` name 实测：

```
od_sph     右眼球镜
od_cyl     右眼柱镜
od_axis    右眼轴位 (select dropdown，含 "None")
os_sph     左眼球镜
os_cyl     左眼柱镜
os_axis    左眼轴位

pd         总瞳距 (单值)
pd_l       左单眼瞳距 (开 "2 PD Numbers" 后启用)

od_pv      右眼 prism value (主?)
od_bd      右眼 base direction (BU/BD/BI/BO)
od_pv_r    右眼 prism value (副?，可能是垂直棱镜)
od_bd_r    右眼 base direction (副)
os_pv      左眼 prism value
os_bd      左眼 base direction
os_pv_r    左眼 prism value (副)
os_bd_r    左眼 base direction (副)
```

> **棱镜实际是 2 组/眼**（水平 + 垂直分量）。我方 schema 只有 `prism_od + prism_base_od`，少了"\_r"分量。如果业务上确实有顾客填两组棱镜，需要加字段。多数处方棱镜是 1 组，可暂不加但 schema 留余地。

## 5. SKU 结构

观察样本：

```
ZJGX955573-04   Cat-eye, mixed, clear
ZJGM597872-02   ...
ZJGT675336-04   ...
ZJGA222021-02   ...
```

模式：`Z + JG + [X|M|A|T] + 6digits + - + 2digit`

- `Z` = brand prefix (Zeelool)
- `JG` = 固定前缀
- 第 4 字符 `X|M|A|T` = 可能编码 Shape 或 Material 或 Series
- 6 位数字 = 商品 ID
- `-NN` = 颜色变体编号

⇒ 同一镜框的不同颜色 = **不同 SKU**，但共享 product_id（去掉 `-NN`）。我方 schema 用 `(products.id, product_colors.color_id)` 表达这个，等价。

## 6. 价格层次

Zeelool 每件订单的总价 = `Frame + Lens base + Lens addons`：

```
Frame:           $7.00 (sale, was $35.95)            ← products.price_cents
Lens (chosen):   $5.00 Standard Eyeglass Lenses      ← lens_options.extra_cents (基础)
Lens addon:      +$18 Blue-Light coating              ← 第 3 张表 "lens_addons"（我方没有）
Lens addon:      +$30 Anti-reflective                ← 同上
Subtotal:        $60.00 + 运费 + 税
```

我方现在的 `lens_options` 9 行（type × index）合并了"功能 + 折射率"，不易扩展涂层叠加。**建议拆为两层**：

```
lens_options (镜片底，决定主用途)
  id, type, index, base_cents
  - single-vision-1.56, $0
  - single-vision-1.61, $20
  - progressive-1.56, $80
  - reading-readers, $5  (just magnification)
  - photochromic-1.56, $40
  - driving-1.56, $50
  - polarized-1.56, $40

lens_addons (可叠加涂层)
  id, label, extra_cents
  - blue-light-coating, $18
  - anti-reflective, $20
  - uv-protection, $0 (默认包含?)
  - scratch-resistant, $10

order_item_lens_addons (M:N)
  order_item_id, addon_id
```

或者保持单表但允许 N 行 lens 选项 per order_item（数组绑定）。

## 7. 与 lool.work 现状的差异 / 待办建议

按"必加 / 推荐 / 可缓"分级：

### 必加（不加会做不出真实 checkout）

1. `products.rim_type`: `'full' | 'semi-rimless' | 'rimless'`
2. `products.frame_width_mm`、`products.lens_height_mm`
3. **`product_lens_options` 白名单表**（已计划中，task 之前讨论过 — 这次确认必要性）—— 用来表达"该镜框支持哪些镜片大类"。Zeelool listing filter 就靠这个。
4. **拆 lens_options 为 base + addons 双层**，否则涂层叠加表达不出来。
5. `lens_options.lens_type` 取值集扩到至少 6 类：`single-vision / progressive / reading-readers / reading-prescription / non-prescription / sunglasses`。

### 推荐

6. `products.spring_hinge` (bool), `products.adjustable_nosepads` (bool), `products.bridge_fit_class`
7. `products.size_class`: `'narrow' | 'medium' | 'wide' | 'extra-wide'`（从 lens_width 推导也行，但单独存便于 listing filter）
8. `products.face_shape_tags_json`（导购用，用于 SEO 页面 / 推荐）
9. Reading "Readers" 路径（无完整处方）：在 `prescriptions` 表加 `reader_magnification REAL` 字段，或新建 `reader_orders` 简化表 — 倾向前者（统一 prescriptions）。

### 可缓

10. 第 2 组 prism（垂直分量）—— 实际处方很少出现，等遇到第一个真实 case 再加。
11. Sunglasses 类型：当前我们只做老花/近视；Zeelool 太阳镜是平行品类。如果以后做，加 `products.sunglasses` (bool) 或单独 `category` 值。

## 8. 下一步建议（先把 admin 做出来）

我方 schema 升级 + admin 后端是配套的。建议步骤：

1. **写 migration 0005**：加 `rim_type / frame_width_mm / lens_height_mm / spring_hinge / adjustable_nosepads / size_class` 到 products
2. **写 migration 0006**：建 `product_lens_options` 白名单表 + `lens_addons` 涂层表 + `order_item_lens_addons` 关联表
3. **改 lens_options 数据**：调整 9 行为 ~12-15 行（按 zeelool 模型重新分类，single-vision / progressive / reading / non-prescription × 1.56/1.61/1.67 + 几个 sunglasses base）
4. **admin API 一并改**：`POST /api/admin/products` body 含新字段；`POST /api/admin/products/:id/allowed-lenses` 维护白名单；`POST /api/admin/lens-addons` 管涂层
5. **catalog API 改**：返回 product 时一并附 `availableLensOptions: [...]` 和 `availableAddons: [...]`，前端 lens picker 直接渲染
6. **前端 checkout flow** 改造（替换设计稿那个简化 wizard）：参考 zeelool 4 步流程

## 9. 几个值得抄的 UX 细节

- **Lens type 卡片**有图 + 描述 + 价格 + 折扣 tag（"10% OFF"），引导明确
- **Readers 简化路径**对老花新手非常友好（不用懂 SPH/CYL，只选 +1.00 +1.50 +2.00 +2.50）
- **Frame Only** 选项（不配镜片）放到第一行 — 对设计师/想自己拿去配镜的用户开放
- **"Save My Prescription"** 复选框 — 登录用户下次可直接调用
- **"2 PD Numbers" toggle** — 单 PD 输入框可一键切到 OD/OS 双 PD
- **"Add Prism" 折叠** — 默认折叠，避免吓到普通用户

## 10. 安全提醒

> 你的 zeelool 凭证（`lucas.xue2020@gmail.com` / `Aa123456@`）已在本次 conversation transcript 暴露。**请立即改密码**（建议 1Password 生成 16+ 位随机串），并且开 2FA。当前调研全程未登录、未提交订单、无购买行为，凭证未被实际使用。
