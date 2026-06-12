# lool.work 文档导航

> 找文档先来这里。每条说明该 doc 是给**谁**看、**啥时**看、**要不要全读**。

## 🔥 当前优先 review 这两份

| 文档                                             | 内容                                    | 你需要做什么        |
| ------------------------------------------------ | --------------------------------------- | ------------------- |
| [`schema.md`](schema.md)                         | D1 schema 现状（17 表全字段）           | 看一遍知道存了什么  |
| [`lens-pricing-model.md`](lens-pricing-model.md) | 镜片单表设计 + min-delta 加价算法（v3） | **decision review** |

## 📐 设计 / 决策类

| 文档                                             | 何时看             |
| ------------------------------------------------ | ------------------ |
| [`schema.md`](schema.md)                         | 改 schema / 加表前 |
| [`lens-pricing-model.md`](lens-pricing-model.md) | 镜片相关业务调整时 |

## 🛠 运维 / 集成类

| 文档                                 | 何时看                                                 |
| ------------------------------------ | ------------------------------------------------------ |
| [`architecture.md`](architecture.md) | 部署 / 改 wrangler.jsonc / 加 secret                   |
| [`api.md`](api.md)                   | 前端集成 storefront API（**v1 旧版**，待 v3 改造重写） |

## 🔬 研究资料（一次性，备查）

放在 `research/` 子目录。**不需要按顺序读完**，业务设计有疑问时来翻。

| 文档                                                                           | 来源 / 用途                                             |
| ------------------------------------------------------------------------------ | ------------------------------------------------------- |
| [`research/lens-supplier-mingyue.md`](research/lens-supplier-mingyue.md)       | 明月光学 2025 批发价表 dump（189 SKU + CNY/USD 双币种） |
| [`research/lens-zeelool-matrix.md`](research/lens-zeelool-matrix.md)           | Zeelool `/api/lens/lens_show` API 119 SKU 完整价格矩阵  |
| [`research/zeelool-product-analysis.md`](research/zeelool-product-analysis.md) | Zeelool 2101 商品 spec 字段分布（v3 enum 取值依据）     |
| [`research/competitor-zeelool.md`](research/competitor-zeelool.md)             | Zeelool 竞品调研全分析                                  |

## 推荐阅读顺序（首次）

1. `schema.md` — 总览（10 分钟翻一遍，知道有哪些表）
2. `lens-pricing-model.md` — 看核心业务逻辑（镜片是产品最复杂的部分）
3. `architecture.md` — 看技术栈和部署
4. `api.md` — 看现有 API（即将重写，了解过 v1 形态即可）
5. `research/*` — **不必读完**，碰到具体设计疑问时按需翻

> 站点根目录还有 `../CLAUDE.md`（Claude 自动加载到 session 上下文，不用手翻）。

---

## 现状速览

- **本地 D1**：v3 schema（5 brands + 24 lens_skus + 6 addons + 158 supplier rows）
- **生产 D1**：仍 v1（等 storefront API 改造后协同部署）
- **Admin 后端**：login/logout/me + products GET+POST 已写，待补 PATCH/DELETE/colors/lens-skus
- **生产 worker**：跑 v1，公开 storefront 在线
- **未做**：支付（task #8）、admin Phase 2 UI、storefront API v3 升级
