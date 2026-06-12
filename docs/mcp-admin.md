# lool.work — Admin MCP Server

本 MCP server 把 lool.work 的 admin API 包装成 AI 可调用的 tools。挂上以后你可以直接对 Claude 说"列出最近的订单"、"把这个 lens SKU 改成 active=false"、"创建一个新的供应商"，Claude 会自己去调对应的 API。

**部署模式**：本地 stdio server（跑在你自己的机器上，MCP 客户端启动时拉起）。
**认证**：Bearer API token，存本地 env。

参考样板：`buysofa.net/docs/mcp-admin.md`。两套架构等价（PBKDF2 cookie + Bearer 双路认证 + SHA-256 哈希存储 + 软撤销）。

---

## 1. 先拿到 API Token（一次性）

Token 只在创建时显示一次。

### 方式 A：管理后台 UI（推荐）

登录 https://lool.work/admin → 左侧导航 **系统 → API Token**。点"新建 Token"，填备注名称，提交。

明文只显示这一次，复制按钮会把 `lool_xxxxx...` 写到剪贴板。关闭提示后无法再取，漏复制只能撤销重建。

列表里每行都能看到名称 / 创建时间 / 最后使用时间 / 状态（有效 / 已撤销）。撤销后该 token 立即失效但 row 保留以便审计。

### 方式 B：curl（如果 UI 还没起来或要脚本化）

```bash
# 1. 用户名密码登录，把 cookie 存下来
curl -sS -X POST https://lool.work/api/admin/login \
  -H 'content-type: application/json' \
  -d '{"email":"YOUR_EMAIL@example.com","password":"YOUR_PASSWORD"}' \
  -c /tmp/lool-cookies.txt

# 2. 创建 token（用上一步保存的 cookie）
curl -sS -X POST https://lool.work/api/admin/api-tokens \
  -H 'content-type: application/json' \
  -d '{"name":"MCP on lucas-mbp"}' \
  -b /tmp/lool-cookies.txt
# → {"id":"tok-...","name":"MCP on lucas-mbp","token":"lool_xxxxx...",...}
```

⚠ `token` 字段（`lool_...`）就是你需要的明文，**只在这次响应里返回一次**。后续任何接口都拿不到原文。漏复制就只能撤销重建。

### 列出 / 撤销 token

```bash
# 列出（不返回 hash 也不返回明文，只返回元数据）
curl -sS https://lool.work/api/admin/api-tokens -b /tmp/lool-cookies.txt

# 撤销（软删，row 保留以便审计）
curl -sS -X DELETE https://lool.work/api/admin/api-tokens/tok-XXXXX -b /tmp/lool-cookies.txt
```

---

## 2. 把 Token 存到本地

建议放到 `lool.work/.env`（gitignored，仅本地用）：

```bash
LOOL_API_TOKEN=<your-lool-api-token>
```

别提交到 git。Token 泄露了就 `DELETE /api/admin/api-tokens/<id>` 把对应行撤销。

---

## 3. 安装 MCP server

```bash
cd lool.work/mcp-server
npm install   # 或 bun install
```

`package.json` 里已经有 `@modelcontextprotocol/sdk` 的依赖声明。

---

## 4. 配置 MCP 客户端

### Claude Code

编辑 `~/.claude/settings.json`（或项目级的 `.mcp.json`），加一段：

```json
{
  "mcpServers": {
    "lool": {
      "command": "node",
      "args": ["<absolute-path-to-lool.work>/mcp-server/server.mjs"],
      "env": {
        "LOOL_API_URL": "https://lool.work",
        "LOOL_API_TOKEN": "lool_xxxxx...替换成你的..."
      }
    }
  }
}
```

重启 Claude Code。`/mcp` 里应该能看到 `lool` server，状态 `connected`，当前 admin MCP 暴露 38 个 tool。

### Claude Desktop

`~/Library/Application Support/Claude/claude_desktop_config.json` 里同样的结构。

---

## 5. 提供的 Tools（当前共 38 个）

### 数据库通用读

- `list_tables` — 列所有表 + 行数
- `query_table(name, limit?, offset?, orderBy?, orderDir?)` — 分页读任何表（`password_hash` / `token_hash` / `code_hash` 自动脱敏）

### 商品（products）

- `list_products(kind?, q?, limit?, offset?, archived?)` — 分页列出
- `get_product(id)` — 单条全字段（含 colors[]）
- `create_product(slug, product_kind, name{zh,en}, price_cents, ...)` — 新建
- `update_product(id, ...)` — 部分更新；`archived: true` 软归档
- `delete_product(id, hard?)` — 默认软归档；`hard:true` 硬删

### 商品颜色（product_colors）

- `add_product_color(product_id, color_id, label, hex, images, ...)` — 加单个颜色
- `update_product_color(product_id, color_id, ...)` — 改单个
- `delete_product_color(product_id, color_id)` — 删单个
- `replace_product_colors(product_id, colors[])` — 全量替换

### 镜片 SKU（lens_skus）

- `list_lens_skus(brand_id?, prescription_type?, q?, limit?, offset?)`
- `create_lens_sku(id, brand_id, prescription_type, category, refractive_index, retail_cents, ...)`
- `update_lens_sku(id, ...)`
- `delete_lens_sku(id, hard?)` — 默认软停（active=0）

### 镜片品牌（lens_brands）

- `list_lens_brands`
- `create_lens_brand(id, name_zh, name_en, tier?, ...)`
- `update_lens_brand(id, ...)`
- `delete_lens_brand(id, hard?)`

### 供应商（suppliers）

- `list_suppliers(kind?, inactive?)`
- `create_supplier(id, name_zh, name_en, kind, ...)`
- `update_supplier(id, ...)`
- `delete_supplier(id, hard?)`

### 订单（orders）

- `list_orders(status?, q?, limit?, offset?)`
- `get_order(id)` — 含 order_items[]
- `update_order(id, status?, payment_*?, ship_*?, email?)` — 状态变更时服务器自动盖时间戳

### 物流（shipments）

- `list_shipments(status?, limit?, offset?)`
- `create_shipment(order_id, carrier?, tracking_number?, status?)`
- `update_shipment(id, status?, carrier?, tracking_number?)` — `in-transit` 自动盖 `shipped_at`，`delivered` 自动盖 `delivered_at`
- `delete_shipment(id)`

### 处方（prescriptions）

- `list_prescriptions(source?, email?, limit?, offset?)` — 只读，不允许后台手动改

### 后台账号（admin_users）

- `list_admin_users`
- `create_admin_user(email, password, role)`
- `update_admin_user(id, password?, role?, active?)`
- `delete_admin_user(id, hard?)` — 服务器拒绝删除最后一个 active owner

### 首页 banner（home_banners）

- `get_home_banners`
- `set_home_banners(banners[])` — 全量替换；最多 8 个，slot 1-8 唯一

### 审计日志

- `query_audit_log(resource_type?, resource_id?, admin_id?, limit?, offset?)`

---

## 6. 使用示例（对 Claude 说）

- "列一下最近 20 条 pending 订单"
- "把 lens SKU `mr8-1.61-blue` 的 retail_cents 改成 6900"
- "新建一个 lens brand：id=zeiss，name_zh=蔡司，name_en=Zeiss，tier=premium"
- "把订单 ord-XXX 标记成 paid，payment_provider=airwallex"
- "给订单 ord-XXX 创建一个 shipment，承运商 dhl，tracking 1234567"
- "把 product `pr-aaa` 的 obsidian 颜色 hex 改成 #1a1a1a"
- "查 audit log 看谁改过 product `pr-aaa`"
- "看一下 lens_skus 表里前 5 条按 created_at 倒序"

---

## 7. 安全说明

- Token 存储为 SHA-256 hash（`admin_api_tokens.token_hash`），服务端不保留明文。
- Token 有 `revoked_at` 字段，撤销后立即失效，不用等过期。
- Token 没有过期时间。如果你不想要一个永久 token，定期建新的、撤销旧的。Token 支持 `scope`: `write`（默认，完整 admin 权限）或 `read`（只能 GET/HEAD；写请求服务端返回 `403 read_only_token`）。
- Bearer auth 和 Cookie session 两路并存：浏览器 admin UI 继续用 cookie，MCP / curl 用 Bearer。两路通过同一 `requireAdmin()` 校验。
- `last_used_at` 每次成功调用都会更新（fire-and-forget），可以在 `admin_api_tokens` 表里看哪些 token 还活着。
- `query_table` 自动脱敏：`admin_users.password_hash`、`admin_api_tokens.token_hash`、`order_otp.code_hash` 都会被截断成前 6 字符 + 长度提示。

---

## 8. 故障排查

| 症状                                     | 可能原因                          | 怎么查                                                                       |
| ---------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------- |
| MCP 连不上                               | Node < 18 或 SDK 装失败           | `node -v` / `cd mcp-server && npm install`                                   |
| 所有 tool 返回 401                       | token 错 / 已撤销 / 环境变量没传  | 检查 `env.LOOL_API_TOKEN`；跑 `query_table` 看 `admin_api_tokens.revoked_at` |
| tool 返回 409 `last_owner_protected`     | 想删/降级最后一个 owner           | 先创建另一个 owner，再操作                                                   |
| `query_table` 返回 404 `table_not_found` | 表名拼错或不在白名单              | 先 `list_tables` 看真实表名                                                  |
| 创建/更新返回 400 `invalid_*`            | 字段值不在合法集合                | 看对应 `src/routes/api/admin/<resource>/index.ts` 顶部的 `VALID_*` Set       |
| `last_used_at` 没动                      | tool 调用其实失败了（401 不计算） | 看 client 收到的 `isError: true` 输出                                        |

---

## 9. 与 buysofa.net 的差异

| 维度           | buysofa.net                                           | lool.work                                                      |
| -------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| 后端框架       | Cloudflare Pages Functions（`functions/api/admin/*`） | TanStack Start file routes（`src/routes/api/admin/*`）         |
| Cookie session | 不透明 token + DB 查 admin_sessions                   | HMAC-签名自验证 cookie，无 admin_sessions 表                   |
| Token prefix   | `buysofa_`                                            | `lool_`                                                        |
| Tool 数        | 21                                                    | 42（多了 lens 三件套 + 供应商 + 处方 + audit log + banner 等） |
| 资源专属命名   | products/species/palettes（动物/调色板）              | products/lens_skus/lens_brands/lens_addons/suppliers（眼镜）   |

两边代码风格保持一致：脱敏列表、HTTP helper、stdio 启动方式都对得上。

## 10. LoolOS / Readonly MCP

不要把本 admin MCP 直接给 LoolOS 长期自主使用。LoolOS 应使用只读 MCP：[`docs/mcp-readonly.md`](mcp-readonly.md)，并配 `scope=read` 的 API token。
