# lool.work — 架构 & 运维

## 技术栈

| 层           | 选型                                                    | 理由                                              |
| ------------ | ------------------------------------------------------- | ------------------------------------------------- |
| 框架         | TanStack Start + TanStack Router                        | 设计稿 Lovable 自带；SSR + 文件路由               |
| UI           | React 19 + Tailwind v4 + Radix（shadcn 风格）           | 设计稿原版                                        |
| 状态         | 客户端 React Context（cart/favorites）+ localStorage    | 无登录系统                                        |
| i18n         | 自建（`src/lib/i18n.tsx` 字典 ~3000 行 / 10+ 语言）     | 设计稿原版                                        |
| 运行时       | **Cloudflare Workers**（**不是 Pages**）                | 单 Worker 内置 SSR + API；TanStack Start 官方推荐 |
| 数据库       | Cloudflare D1（sqlite）binding `DB`                     | 全球边缘读，与 buysofa.net 一致                   |
| 对象存储     | Cloudflare R2 bucket `lool-work-rx` binding `RX_BUCKET` | 处方图片 / PDF                                    |
| 邮件         | Resend HTTPS API                                        | 已在 `lool.work` 域验证                           |
| 支付（计划） | Airwallex 主 + PayPal 补                                | 见根 `CLAUDE.md`                                  |

## Cloudflare 资源

CF 账号：`lucas.xue2020@gmail.com`，account_id `357d6ed4408057dad5842ed41678f825`。

| 资源          | 名称                                  | binding     | 备注                                                       |
| ------------- | ------------------------------------- | ----------- | ---------------------------------------------------------- |
| Worker        | `lool-work`                           | —           | SSR + API 单 Worker                                        |
| D1 数据库     | `lool-work`                           | `DB`        | id `d6e85c72-d1ff-4b7f-b460-3fa5ea36ede5`，region APAC/SIN |
| R2 bucket     | `lool-work-rx`                        | `RX_BUCKET` | 处方上传                                                   |
| Custom domain | `lool.work`                           | —           | 自动签 SSL                                                 |
| Custom domain | `www.lool.work`                       | —           | 同上                                                       |
| Workers.dev   | `lool-work.lucas-xue2020.workers.dev` | —           | fallback                                                   |
| Var           | `RESEND_FROM=noreply@lool.work`       | —           | 公开（不是 secret）                                        |
| Var           | `SITE_URL=https://lool.work`          | —           | 公开                                                       |

## Secrets 管理

| Key                      | 用途                        | 来源                                                  |
| ------------------------ | --------------------------- | ----------------------------------------------------- |
| `RESEND_API_KEY`         | Resend 发件 token           | Resend 控制台                                         |
| `SESSION_SECRET`         | 账户 cookie HMAC key        | 自生成 32 byte hex                                    |
| `STRIPE_PUBLISHABLE_KEY` | Stripe `pk_...`（前端用）   | Stripe Dashboard → Developers → API keys              |
| `STRIPE_SECRET_KEY`      | Stripe `sk_...`（后端用）   | 同上                                                  |
| `STRIPE_WEBHOOK_SECRET`  | Stripe `whsec_...` 签名校验 | Stripe Dashboard → Webhooks → 创建 endpoint 后 Reveal |
| `PAYPAL_CLIENT_ID`       | PayPal client ID（未上线）  | PayPal Developer                                      |
| `PAYPAL_CLIENT_SECRET`   | PayPal secret（未上线）     | 同上                                                  |

**本地 dev**: `.dev.vars` 文件（gitignored，与 `wrangler.jsonc` 同目录），格式 `KEY=VALUE`。`@cloudflare/vite-plugin` 自动加载到 Worker runtime 的 `env`。样例见 `.dev.vars.example`。

**生产**: `wrangler secret put <NAME>`（交互式粘贴，不进 git）。

```bash
wrangler secret put RESEND_API_KEY            # 已上传 ✅
wrangler secret put SESSION_SECRET            # 已上传 ✅
wrangler secret put STRIPE_PUBLISHABLE_KEY    # 已上传 ✅
wrangler secret put STRIPE_SECRET_KEY         # 已上传 ✅
wrangler secret put STRIPE_WEBHOOK_SECRET     # 已上传 ✅（endpoint `we_1TbCL9CSBD46PJJhDKONwfCk`）
```

### Stripe webhook 注册

部署完后，到 Stripe Dashboard → Developers → Webhooks → **Add endpoint**：

- **Endpoint URL**: `https://lool.work/api/checkout/stripe-webhook`
- **Events**: `payment_intent.succeeded` + `payment_intent.payment_failed`
- 创建后页面会显示 **Signing secret** (`whsec_...`) — 这就是 `STRIPE_WEBHOOK_SECRET`

本地 dev 调试用 `stripe listen --forward-to localhost:8080/api/checkout/stripe-webhook`，CLI 会输出一条临时 `whsec_` 写到 `.dev.vars`。

> **架构原则**：`lool.work/.env` 是本地 secret 草稿（gitignored），仅本地脚本（如 `scripts/feishu-bot/`）参考用。`.dev.vars` 才是 wrangler / Worker runtime 真正读的文件。两者互不相干。

## 目录结构

```
lool.work/
├─ wrangler.jsonc          worker 配置 + 所有 binding
├─ vite.config.ts          直接组合 cloudflare/tanstack-start/react/tailwind/tsconfigPaths
├─ tsconfig.json           @ alias → src/
├─ worker-configuration.d.ts  wrangler types 生成的 Env 类型
├─ CLAUDE.md               session-面 onboarding（供 Claude 自动加载）
├─ docs/                   ⭐ 本目录：人类审查文档
│  ├─ schema.md            D1 schema 完整字段
│  ├─ api.md               API endpoint 完整参考
│  └─ architecture.md      本文件（架构 / 运维 / secrets / 部署）
├─ migrations/             D1 migrations（按文件名顺序）
├─ public/                 静态资源（frame PNG、字体、favicon）
└─ src/
   ├─ data/products.ts     设计稿硬编码（占位，最终由 /api/catalog 取代）
   ├─ contexts/            Cart / Favorites（localStorage）
   ├─ hooks/               use-mobile, use-geo-recommend
   ├─ lib/i18n.tsx         多语言字典
   ├─ components/          ui/* (Radix), layout/Header+Footer, dev/I18nVerifier
   ├─ assets/              hero / review user / brand 图
   ├─ styles.css           Tailwind + 设计 tokens
   ├─ server/              ⭐ 后端 helper
   │  ├─ db.ts             getDB() ← cloudflare:workers env.DB
   │  ├─ email.ts          sendEmail()，缺 key 时降级 console
   │  ├─ ids.ts            nanoid / generateOrderNumber / sha256Hex
   │  └─ otp.ts            requestOtp / verifyOtp
   ├─ routes/
   │  ├─ __root.tsx        全局壳（I18n + Cart + Favorites + Header + Footer）
   │  ├─ index.tsx + 27 其他页面路由
   │  └─ api/              ⭐ server-side endpoints
   │     ├─ catalog.ts
   │     ├─ orders/index.ts
   │     ├─ otp/request.ts + verify.ts
   │     └─ prescriptions/index.ts + upload.ts
   ├─ router.tsx           createRouter
   └─ routeTree.gen.ts     由 @tanstack/router-plugin 自动生成
```

## 本地开发

需要 **Node 22.13+**（TanStack Start 依赖）。

```bash
nvm use 22.13.0
bun install                  # 或 npm install
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars 填入真实 RESEND_API_KEY
bun run dev                  # http://localhost:8080
```

dev 模式下：

- vite SSR + Worker runtime（@cloudflare/vite-plugin 通过 miniflare/workerd 提供）
- D1 是本地 sqlite (`.wrangler/state/v3/d1/...`)，与远端独立
- R2 走 miniflare 内存模拟
- `cloudflare:workers` 虚拟模块解析 `env.DB / env.RX_BUCKET / env.RESEND_FROM / env.RESEND_API_KEY`

> ⚠️ **vite.config.ts 不再用 Lovable 预设**。Lovable 的 `@lovable.dev/vite-tanstack-config` 在 dev 下不加载 cloudflare plugin（build-only），导致 `cloudflare:workers` 无法解析。已改为直接组合 plugins，与 TanStack Start 官方 Cloudflare 部署指南一致。

## D1 migrations

```bash
# 本地建表 + seed
wrangler d1 migrations apply lool-work --local

# 生产
wrangler d1 migrations apply lool-work --remote

# 临时查询
wrangler d1 execute lool-work --local  --command "SELECT * FROM products LIMIT 3"
wrangler d1 execute lool-work --remote --command "SELECT COUNT(*) FROM order_items"
```

详细 migration 历史见 `schema.md` 末尾。

## 部署

```bash
bun run build               # vite build → server entry
wrangler deploy             # 上传到 Workers
```

部署后会列出 triggers：

```
  https://lool-work.lucas-xue2020.workers.dev   # workers.dev fallback
  lool.work (custom domain)
  www.lool.work (custom domain)
```

## Resend 邮件

发件域 `lool.work` 已在 Resend 控制台验证（DKIM/SPF DNS 由 CF 域名管理）。统一发件人地址 `noreply@lool.work`，由 `wrangler.jsonc.vars.RESEND_FROM` 注入。

OTP 邮件模板硬编码在 `src/server/otp.ts:requestOtp`，未来如需更多邮件类型（订单回执、发货通知）应抽象成 template 系统。

## Admin 计划

> 决策更新（2026-04-26）：根 `CLAUDE.md` 删除"独立 admin 仓库"约定，改为**每站自建 admin**。

待规划工作：

- `admin_users` 表已 ready（bcrypt password_hash）
- 待建 endpoints：`/api/admin/login`, `/api/admin/products` CRUD, `/api/admin/products/:id/colors`（带 frame_png 上传到新 R2 bucket `lool-work-products`）
- 待建路由：`/admin` 受密码保护
- 首个 admin 通过 `wrangler d1 execute --command "INSERT INTO admin_users ..."` 手动创建

商品 frame PNG 应单独存 bucket `lool-work-products`，与 `lool-work-rx`（处方）隔离 —— 公开访问 vs 隐私数据生命周期不同。

## Git 与上游同步

```bash
# origin = lucasxue2/lool.work（我们的 fork）
# upstream = vwang1630-ctrl/spectacle-style（设计稿原仓库）
git fetch upstream
git merge upstream/main
```

设计稿更新后我们 merge 进来，再视情况写新 D1 migration（如颜色 palette 改动）。

## 故障排查

| 症状                                      | 可能原因                                                                                             |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| dev 启动后 `/api/*` 返 500 "fetch failed" | HMR 状态卡住，重启 dev server                                                                        |
| `cloudflare:workers` 模块找不到           | vite.config.ts 用了 Lovable 预设；改回直接组合 plugins                                               |
| `wrangler types` 后类型仍缺 binding       | wrangler.jsonc 改完要 rerun `wrangler types`                                                         |
| D1 写入 `attempts` 之类字段 NULL          | 0001 schema 该列默认 0，但旧 row INSERT 时未给值；检查 INSERT 语句字段列表                           |
| Resend 发件 SPAM 文件夹                   | 域 DKIM/SPF 还没验证完，或目标 inbox 第一次见此发件域                                                |
| 自定义域 DNS 不生效                       | 本地 resolver 缓存（家用路由器/macOS）；用 `host`、Cloudflare 1.1.1.1 验证；workers.dev URL 始终可用 |
