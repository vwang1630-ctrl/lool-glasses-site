# lool.work — API 参考

所有 endpoint 在 `src/routes/api/` 下，由 TanStack Start 文件路由 + `server.handlers` 暴露。
SSR Worker 域名：`https://lool.work`（生产）/ `http://localhost:8080`（本地 dev）。
请求/响应均 JSON（`/api/prescriptions/upload` 例外，是 multipart）。
价格字段统一 `*Cents` (INTEGER 美分)，时间字段 epoch ms。

## 总览

| Method | Path                           | 用途                                     | 已实现    |
| ------ | ------------------------------ | ---------------------------------------- | --------- |
| GET    | `/api/catalog`                 | 商品 + 颜色 + 镜片选项                   | ✅        |
| POST   | `/api/orders`                  | 创建 pending 订单 + Stripe PaymentIntent | ✅        |
| POST   | `/api/checkout/stripe-webhook` | Stripe webhook（payment_intent.\*）      | ✅        |
| POST   | `/api/otp/request`             | 申请邮箱验证码                           | ✅        |
| POST   | `/api/otp/verify`              | 验证 + 一次性返回订单/处方               | ✅        |
| POST   | `/api/prescriptions`           | 提交手动验光参数                         | ✅        |
| POST   | `/api/prescriptions/upload`    | 处方单 multipart 上传到 R2               | ✅        |
| —      | `/api/admin/*`                 | 后台管理（商品/颜色 CRUD/认证）          | ⏳ 待规划 |

---

## GET /api/catalog

返回全部上架商品（archived_at IS NULL）+ 颜色变体 + 镜片选项。给商城首页 / PDP / 选镜流程用。
缓存：`Cache-Control: public, max-age=60, s-maxage=300`。

**响应**

```jsonc
{
  "products": [
    {
      "id": "p-pres-01",
      "slug": "aurora-tortoise",
      "category": "presbyopia", // 'presbyopia' | 'myopia'
      "style": "minimal",
      "material": "acetate",
      "shape": "round",
      "genders": ["unisex", "women"],
      "fashion": true,
      "name": { "zh": "Aurora 玳瑁圆框", "en": "Aurora Tortoise Round" },
      "priceCents": 2600,
      "originalPriceCents": 3900,
      "weightG": 18,
      "rating": 4.8,
      "reviewCount": 312,
      "size": { "lensWidth": 49, "bridge": 21, "temple": 145 }, // mm
      "framePng": "/frames/frame-tortoise.png",
      "hero": "/frames/frame-tortoise.png",
      "isNew": false,
      "bestseller": true,
      "highlights": {
        "zh": ["醋酸纤维板材", "重量仅 18g", "渐进多焦可选", "去老年化设计"],
        "en": ["Premium acetate", "Just 18g", "Progressive optional", "Ageless silhouette"],
      },
      "colors": [
        {
          "id": "tortoise",
          "label": { "zh": "玳瑁", "en": "Tortoise" },
          "hex": "#8c5a2b",
          "framePng": "/frames/frame-tortoise.png",
        },
        // ...每商品颜色由 admin 上传决定
      ],
    },
  ],
  "lenses": [
    {
      "id": "single-1.56",
      "type": "single",
      "index": "1.56",
      "extraCents": 0,
      "label": { "zh": "单光 1.56", "en": "Single Vision 1.56" },
    },
    // 9 行：3 type × 3 index
  ],
}
```

---

## POST /api/orders

创建一张 pending 订单 + 对应 order_items + **同时创建 Stripe PaymentIntent**，并把 `payment_provider='stripe'` / `payment_intent_id` 写入订单行。前端用响应里的 `clientSecret` 渲染 Stripe Payment Element 收单；webhook 落 `paid`。

**请求**

```jsonc
{
  "email": "alice@example.com",
  "contentLang": "zh", // optional, 用户当前语言
  "items": [
    {
      "productId": "p-pres-01",
      "colorId": "tortoise", // optional
      "qty": 1,
      "lensType": "single", // 'single' | 'progressive' | 'blue'
      "lensIndex": "1.56", // '1.56' | '1.61' | '1.67'
      "prescriptionId": null, // optional，引用已有处方；null 时镜片不带度数（如纯防蓝光）
    },
  ],
  "shipping": {
    "recipient": "Alice Chen",
    "country": "US",
    "zip": "94105",
    "address": "123 Market St, San Francisco",
    "phone": "+1-415-555-0100",
  },
}
```

服务器拉取当前 `products.price_cents` + `lens_skus.retail_cents` 作 snapshot；运费 $8（满 $100 免运），税 5%。

**响应**

```jsonc
{
  "orderId": "K3aJv9pQrLm2bN8cT4dE3", // 内部 nanoid
  "orderNumber": "LMO-A4F7K9P2", // 用户可见
  "status": "pending",
  "subtotalCents": 2600,
  "shippingCents": 800,
  "taxCents": 130,
  "totalCents": 3530,
}
```

**错误码**：`invalid_email` / `no_items` / `invalid_qty` / `incomplete_shipping` / `product_not_found:<id>` / `lens_not_found:<type>-<index>` / `payment_intent_failed`（502，Stripe 创建 PaymentIntent 失败；订单未落库）。

响应里 `payment.clientSecret` 直接喂给 Stripe Elements (`<Elements options={{ clientSecret }}>`)，用户在 PaymentElement 输入后 `stripe.confirmPayment({ elements, redirect: 'if_required' })`；成功后 webhook 异步翻 `paid`。

---

## POST /api/checkout/stripe-webhook

Stripe → 我们的 webhook。校验 `Stripe-Signature` header 后翻订单状态：

| 事件                            | 动作                                                         |
| ------------------------------- | ------------------------------------------------------------ |
| `payment_intent.succeeded`      | `orders.status='paid'`、`paid_at=now`、写入 `payment_method` |
| `payment_intent.payment_failed` | `orders.status='cancelled'`、`cancelled_at=now`              |
| 其它事件                        | 直接 200 OK 忽略                                             |

只在 `status='pending'` 时翻一次，避免重复 webhook 投递把已发货订单回滚。

**注册**: Stripe Dashboard → Developers → Webhooks → Add endpoint `https://lool.work/api/checkout/stripe-webhook`，事件勾 `payment_intent.succeeded` + `payment_intent.payment_failed`，创建后 Reveal 得到的 `whsec_...` 即 `STRIPE_WEBHOOK_SECRET`。

---

## POST /api/otp/request

请求 6 位 OTP，10 分钟过期。先 invalidate 同邮箱+用途下未使用的旧码，再 INSERT 新 hash 入库（不存明文），最后通过 Resend 发邮件。即使发件失败也返回 `{ok:true}`（不泄漏邮箱是否注册）。

**请求**

```jsonc
{ "email": "alice@example.com", "purpose": "lookup_order" } // 'lookup_order' | 'lookup_rx'
```

**响应**

```jsonc
{ "ok": true }
```

**错误码**：`invalid_email` / `invalid_purpose`。

---

## POST /api/otp/verify

验证 OTP。成功后 mark `used_at`（一次性），并直接返回该 email 名下的订单 + 处方。无 session、无 token —— 用户每次查单都重新走 request → verify。

**请求**

```jsonc
{ "email": "alice@example.com", "purpose": "lookup_order", "code": "482917" }
```

**响应（成功）**

```jsonc
{
  "ok": true,
  "orders": [
    {
      "id": "K3aJv9pQrLm2bN8cT4dE3",
      "orderNumber": "LMO-A4F7K9P2",
      "status": "paid", // pending|paid|processing|shipped|...
      "subtotalCents": 2600,
      "shippingCents": 800,
      "taxCents": 130,
      "totalCents": 3530,
      "shipping": { "recipient": "Alice Chen", "country": "US", "zip": "94105", "address": "..." },
      "paidAt": 1745677800000,
      "shippedAt": null,
      "deliveredAt": null,
      "cancelledAt": null,
      "createdAt": 1745677800000,
      "items": [
        {
          "id": "...",
          "productId": "p-pres-01",
          "productSlug": "aurora-tortoise",
          "colorId": "tortoise",
          "qty": 1,
          "name": { "zh": "Aurora 玳瑁圆框", "en": "Aurora Tortoise Round" },
          "framePng": "/frames/frame-tortoise.png",
          "lens": { "type": "single", "index": "1.56", "extraCents": 0 },
          "prescriptionId": null,
          "unitFrameCents": 2600,
          "lineTotalCents": 2600,
        },
      ],
    },
  ],
  "prescriptions": [
    {
      "id": "AgmSlF4gLIGCIfGt2MB1S",
      "label": { "zh": "日常老花", "en": "Daily reading" },
      "source": "manual", // 'manual' | 'upload' | 'measure-pd'
      "sph": { "od": 1.5, "os": 1.5 },
      "cyl": { "od": null, "os": null },
      "axis": { "od": null, "os": null },
      "add": { "od": null, "os": null },
      "pd": { "total": 62, "odHalf": null, "osHalf": null },
      "hasUpload": false,
      "examDate": null,
      "notes": null,
      "createdAt": 1745677800000,
    },
  ],
}
```

**错误（HTTP 401，body 中 reason）**：`no_code` / `expired` / `used` / `wrong` / `too_many_attempts`（超过 5 次失败）/ `verify_failed`。

---

## POST /api/prescriptions

提交手动 / 量瞳距得到的处方参数（不带文件）。文件上传走 `/api/prescriptions/upload`。

**请求**（所有度数字段可选，但应有意义；axis 0–180）

```jsonc
{
  "email": "alice@example.com",
  "label": { "zh": "日常老花", "en": "Daily reading" }, // optional
  "source": "manual", // 'manual' | 'measure-pd'
  "sph": { "od": 1.5, "os": 1.5 },
  "cyl": { "od": -0.75, "os": -0.5 },
  "axis": { "od": 90, "os": 85 },
  "add": { "od": 1.0, "os": 1.0 },
  "prism": { "od": 0.5, "baseOd": "BU", "os": 0.5, "baseOs": "BU" }, // optional
  "pd": { "total": 62, "odHalf": 31, "osHalf": 31 },
  "examDate": 1745000000000, // optional, epoch ms
  "notes": "Quick read at home", // optional
}
```

**响应**

```jsonc
{ "id": "AgmSlF4gLIGCIfGt2MB1S" }
```

**错误码**：`invalid_email` / `invalid_source` / `axis_od_out_of_range` / `axis_os_out_of_range`。

---

## POST /api/prescriptions/upload

上传纸质 / PDF 处方单。文件存到 R2 bucket `lool-work-rx`（key 格式 `rx/<email>/<id>.<ext>`），同时在 `prescriptions` 插入 `source='upload'` 行（具体度数留待 admin / OCR 后续填）。

**请求**: `Content-Type: multipart/form-data`

| Field     | Required | 说明                                                       |
| --------- | -------- | ---------------------------------------------------------- |
| `email`   | ✅       | string                                                     |
| `file`    | ✅       | image/jpeg, image/png, image/webp, application/pdf；≤10 MB |
| `labelZh` | optional | string                                                     |
| `labelEn` | optional | string                                                     |

**响应**

```jsonc
{
  "id": "AgmSlF4gLIGCIfGt2MB1S",
  "key": "rx/alice@example.com/AgmSlF4gLIGCIfGt2MB1S.jpg",
}
```

**错误码**：`invalid_form` / `invalid_email` / `missing_file` / `empty_file` / `file_too_large`（HTTP 413）/ `unsupported_mime`（HTTP 415）/ `r2_binding_missing`。

---

## 前端集成笔记

- 所有客户端目前还在用 `src/data/products.ts` 的硬编码数据；最终应替换为 `fetch('/api/catalog')`。
- `src/contexts/CartContext.tsx` 是 localStorage 购物车；checkout 提交时拼出 `/api/orders` 请求体即可。
- `/account` 页面应改造为：先弹邮箱输入 → POST otp/request → 输入 6 位码 → POST otp/verify → 用响应里的 `orders` / `prescriptions` 渲染 tab。
- 处方上传按钮从 account 或 PDP 触发，POST 到 `/api/prescriptions/upload`，回填 `prescriptionId` 到购物车 item。

## 错误格式约定

所有 4xx / 5xx 响应统一：

```jsonc
{ "error": "<machine_code>", "message": "<optional human readable>" }
```

机器可读的 `error` code 跟随业务语义（不只是 HTTP status），便于前端做差异化提示（如 `expired` 走"重新发送验证码"按钮）。

## CORS / 鉴权

- 所有 `/api/*` 当前同源（lool.work），无 CORS。
- 客户端 endpoint 都不需要 token（catalog 公开；OTP 自带防护；订单/处方按邮箱归属）。
- `/api/admin/*` 待建，将走密码登录 + cookie session（admin_users 表已 ready）。
