# feishu-bot — 飞书 ↔ Codex 桥接

> 把飞书（Lark）群里某个话题的消息转发给本机的 `codex` 或 `claude` CLI，回贴结果到该话题。
> 这个群是 lool.work 的**报修群**：成员发 bug / 改动需求进来，bot 走
> [`feishu-codex-skill`](../.codex/skills/feishu-codex-skill/SKILL.md) 工作流
> 分析、改代码、发布。

代码位置：`scripts/feishu-bot/`（**整个目录在 `.gitignore` 里，不入库**——纯本地个人运维工具，与 lool.work 站点运行时无任何耦合，删掉它站点照常构建/部署）。

---

## 1. 它是什么

一个常驻在 Lucas 本机（Mac）的 Node 长连接进程：

- 通过飞书开放平台 **WebSocket 长连接**（`lark.WSClient`）订阅群消息事件——**不需要公网 webhook URL**，跑在 localhost / NAT 后面也行。
- 收到指定群的消息后，按 `FEISHU_AGENT` 选择本地 CLI：`codex exec --json ...` 或 `claude -p --output-format json ...`，并调用对应 skill（`/feishu-codex-skill` 或 `/feishu-claude-skill`）跑一轮，把结果 `reply_in_thread` 回贴到原话题。
- 每个飞书「话题（thread）」会分别保存 Codex / Claude session，能持续多轮对话；token 用量按话题累计，附在每条回复脚注。

只服务**一个群**：优先读 `FEISHU_CHAT_ID`，兼容 `FEISHU_CODEX_CHAT_ID` / `FEISHU_CLAUDE_CHAT_ID`。CLI 运行目录固定为仓库根 `lool.work/`。

> ⚠️ **不部署到 Cloudflare**。它要 `spawn` 本地 CLI、读写本地仓库目录，是有状态长驻进程，不符合 Workers serverless 模型。这是站内唯一一个不走 CF 部署的组件。

---

## 2. 工作原理

```
飞书 App（手机/桌面）
   │  用户在话题里发消息
   ▼
飞书开放平台  ──WebSocket 长连接──▶  feishu-bot 进程（本机）
                                        │ 1. 校验：群 == FEISHU_CODEX_CHAT_ID？发送者 == allowlist？在话题里？
                                        │ 2. 入队（每个 thread 串行）
                                        │ 3. spawn active CLI（cwd = lool.work/）
                                        │ 4. 解析 JSONL 输出，存 thread_id + 累计用量
                                        ▼
                                   codex exec resume ... / claude --resume ...
                                        │
                                        ▼
飞书 App  ◀──reply_in_thread──  回贴结果文本 + 脚注（in/out/cache/turns）
```

### 准入规则

收到 `im.message.receive_v1` 事件后，逐条检查，任一不过就静默丢弃：

1. **群匹配**：`chat_id` 必须等于 `FEISHU_CHAT_ID`（兼容旧变量）。
2. **必须在话题里**：消息必须有 `thread_id`（飞书群「话题」功能）。非话题消息跳过——因为话题 = 会话上下文边界。
3. **消息类型**：收 `text` / `post` / `image` / `file`（仅 `.zip`）。`post` 取其中纯文字 + 内嵌图片；`image` 下载图片本身；`file` 仅在文件名以 `.zip` 结尾时处理（用于镜框 SKU 素材包，见下「附件处理 · zip」）；其余类型（非 zip 文件 / `audio` / 视频 / 表情等）静默丢弃并打日志。

### 附件处理（图片 / 飞书文档）

bot 在把消息交给 active agent 前，先把附件解析成 agent 能消化的形式：

- **图片**：`image` 消息、以及 `post` 里内嵌的图，都通过 `im/v1/messages/{id}/resources/{key}?type=image` 下载到 `scripts/feishu-bot/tmp/`（按 magic byte 判扩展名），并在 prompt 里附上绝对路径——Codex 用本地图像查看工具看图。
- **飞书云文档**：扫描消息文字里的飞书文档链接（`/docx/` 直接取，`/wiki/` 先 `wiki/v2/.../get_node` 解析到 docx），调 `docx/v1/documents/{id}/raw_content` 抓正文，内联进 prompt。读取失败（无权限等）把失败原因一并带给 Codex。
  > ⚠️ 应用只能读**对它开放**的文档：要么文档所有者把本飞书应用加为协作者，要么文档设为「组织内可读」。私有文档会返回无权限。
- **zip 文件**（`file` 类型且文件名以 `.zip` 结尾）：通过 `im/v1/messages/{id}/resources/{key}?type=file` 下载到 `scripts/feishu-bot/tmp/`，然后 `unzip -o -q` 解到 `lool.work/frames/<slug>/`——其中 `<slug>` = zip 文件名去 `.zip` 后小写转义。若 zip 顶层只有一个目录（典型供应商打包），自动 flatten 一层避免 `frames/<slug>/<slug>/...` 嵌套。bot 在 prompt 里告知 Codex 「素材已解压到 `frames/<slug>/`，请用 `frame-sku-upload` skill 处理」，触发整套镜框 SKU 入库流程。
  > 非 zip 的 file 消息（pdf / docx / 任意附件）目前一律忽略——只在文件名匹配 `.zip` 时才进入处理路径。

> **没有发送者白名单**：群里**任何成员**发的话题消息都会触发当前 agent。安全边界等同于「谁能进这个飞书群」——bot 跑的是免审批 CLI，对 `lool.work/` 仓库有完整读写 + 执行权限，所以**这个群的成员名单要当成生产权限来管**。如需恢复单人限制，见下方「附录：恢复发送者白名单」。

### 会话与累计用量

- **session 持久化**：`scripts/feishu-bot/sessions.json`（gitignored）。结构：
  ```json
  { "<threadId>": { "sessionIds": { "codex": "<id|null>", "claude": "<id|null>" }, "totals": { input/output/cache/reasoning tokens, duration_ms, turns } } }
  ```
- 同一话题再发消息 → 根据 `FEISHU_AGENT` 使用对应 session id resume，上下文延续。
- 每轮把本次 usage 累加进该话题 `totals`，回复脚注显示的是**该话题累计值**（非单轮）。
- 旧版纯字符串条目（`threadId: "uuid"`）启动时自动迁移，`totals` 从 0 起算。
- **每个 thread 串行队列**：同话题多条消息按序处理，不并发（避免 session 竞争）。不同话题之间并行。
- **忙时即时回执**：若某话题正在处理（队列里已有在跑/排队的轮次），新消息会立刻收到一句「我正在处理，下回合会将这句话加入上下文」；该消息仍照常入队，等当前轮次结束后作为下一轮处理。

### 话题记录（状态查询）

每个话题的处理记录写在 `scripts/feishu-bot/topics/`（gitignored，运行时生成）：

- `topics/<threadId>.json` —— 一个话题一个文件：`{ threadId, status, problem, createdAt, updatedAt, rounds: [{ at, in, out, status }] }`。`status` ∈ `处理中` / `待处理` / `已完成` / `出错`。`problem` = 该话题首条消息；`rounds` = 每条消息一轮，含输入与回复。
- `topics/INDEX.md` —— 每次更新自动重建的总览表（按最后更新倒序），一行一个话题：状态 / 话题短 id / 问题摘要 / 轮次数 / 时间。**查状态直接看这个文件。**

消息到达即开记录（状态 `处理中`），Codex 跑完后回填该轮的 `out` + 状态。
管线化场景下每轮各自记账，topic 级状态在有任一轮 `处理中` 时显示 `处理中`。

**首次启动 backfill**：`topics/` 为空时，bot 启动会拉取飞书群全部历史消息（`im/v1/messages` 分页），按 thread 分组重建话题记录（标 `backfilled: true`）。某话题最后一条用户消息没有对应回复 → 该轮标 `待处理`（bot 当时离线或确实没处理），区别于 `处理中`（有进程正在跑）。`topics/` 非空则跳过，不重复 backfill；要重新 backfill 就清空 `topics/` 再重启。

### CLI 调用细节

```
codex exec --json --dangerously-bypass-approvals-and-sandbox -C <repo> -
# resume:
codex exec resume --json --dangerously-bypass-approvals-and-sandbox <sessionId> -

claude -p --output-format json --dangerously-skip-permissions [--resume <sessionId>]
```

- `cwd` 固定为 `lool.work/`，`env` 继承进程环境。
- 喂给 CLI 的 prompt = active skill prefix + 用户消息内容（经 stdin），即每条消息都走 skill 工作流。消息含附件时，内容 = 用户文字 + 下载好的图片绝对路径 + 内联的飞书文档正文（见上「附件处理」）。
- Codex 从 JSONL 输出取 `thread.started.thread_id` / `item.completed(agent_message).text` / `turn.completed.usage`；Claude 从 JSON 输出取 `result` / `session_id` / `usage` / `total_cost_usd` / `duration_ms` / `num_turns`。
- 回复文本超过单条上限（29000 字符）时**自动分段发送**，每段优先在换行处切，并带 `(i/n)` 序号前缀。

### skill 工作流

Codex 走 [`.codex/skills/feishu-codex-skill/SKILL.md`](../.codex/skills/feishu-codex-skill/SKILL.md)，Claude 走 [`.codex/skills/feishu-claude-skill/SKILL.md`](../.codex/skills/feishu-claude-skill/SKILL.md)。每条消息都会被分析，按结论分两个分支：

1. **不需要改代码**（普通提问 / 求助 / 闲聊，或分析后属预期行为 / 误解 / 无法复现）→ 直接给真实答复 / 分析结论，不动文件。
2. **需要改代码** → 改 → `bun run lint` → `bun run build && bunx wrangler deploy` → 触发 `lool-prod-tester` 冒烟测试 → 冒烟 PASS 后 `git commit` + `git push` 到 `main` → 回改动摘要 + Version ID + commit hash。

> ⚠️ 分支 2 会**自动发布到生产并 push 到 main**。结合「无发送者白名单」——任何群成员的一条报修消息都可能触发一次 prod 部署 + 一次 main 提交。

---

## 3. 配置

所有变量放在 **`lool.work/.env`**（仓库根，gitignored）——不是 `scripts/feishu-bot/.env`。进程启动时 `process.loadEnvFile()` 从那里读。

| 变量                    | 必需 | 说明                                      |
| ----------------------- | ---- | ----------------------------------------- |
| `FEISHU_APP_ID`         | ✅   | 飞书自建应用 App ID（`cli_...`）          |
| `FEISHU_APP_SECRET`     | ✅   | 飞书应用 Secret                           |
| `FEISHU_AGENT`          | 可选 | `codex` 或 `claude`，默认 `codex`         |
| `FEISHU_CHAT_ID`        | ✅   | 服务的群 chat*id（`oc*...`）              |
| `FEISHU_CODEX_CHAT_ID`  | 可选 | 旧变量名兼容；未设置 `FEISHU_CHAT_ID` 时才读取 |
| `FEISHU_CLAUDE_CHAT_ID` | 可选 | 旧变量名兼容；前两者都未设置时才读取 |
| `CODEX_BIN`            | 可选 | Codex CLI 路径，默认 `codex`（取 PATH） |
| `CLAUDE_BIN`           | 可选 | Claude CLI 路径，默认 `claude`（取 PATH） |
| `FEISHU_DISCOVER`       | 可选 | 设 `1` 进入发现模式（见下）               |

### 飞书应用侧需要的配置

- 自建应用，开启**事件订阅 → 长连接（WebSocket）模式**。
- 订阅事件：`im.message.receive_v1`（接收消息）。
- 权限 scope：
  - `im:message`（收 / 发消息）—— 必需；下载图片资源（`messages/.../resources`）也用它，够了。
  - `docx:document:readonly`（查看新版文档）—— 接图片不用、**接飞书云文档才需要**。
  - `wiki:wiki:readonly`（查看知识库）—— 用户会贴 `/wiki/` 知识库链接时才需要。
  - 改权限后要在开发者后台**创建版本并发布**，新 scope 才对 `tenant_access_token` 生效。
- 把应用机器人拉进目标群。
- 想让 bot 读某篇飞书云文档，需在该文档里把本应用加为协作者（或文档设为组织内可读）。

---

## 4. 启动 / 部署

它是本机长驻进程，没有 launchd / tmux 自动化配置——目前靠手动起。

### 首次准备

```bash
cd scripts/feishu-bot
npm install            # 或 bun install；node_modules 已 gitignore
# 确认 Codex CLI 在 PATH： which codex
# 确认 lool.work/.env 里 FEISHU_* 变量已填
```

要求：Node ≥ 22.13（`package.json` engines；`process.loadEnvFile` 需 Node ≥20.12）；本机已装并登录 `codex` CLI。

### 跑起来

```bash
cd scripts/feishu-bot
npm start              # = node src/index.mjs
```

启动日志会打印 cwd、群、allowlist，最后 `WSS started — waiting for messages…`。

后台常驻建议（任选）：

```bash
# tmux（推荐，方便随时 attach 看日志）
tmux new -s feishu-bot 'cd scripts/feishu-bot && npm start'

# 或 nohup
cd scripts/feishu-bot && nohup node src/index.mjs > feishu-bot.log 2>&1 &
```

`Ctrl-C` / `SIGTERM` 会优雅关闭 WebSocket 后退出。

### discover 模式（首次找 chat_id / open_id）

不知道群的 `chat_id` 或自己的 `open_id` 时：

```bash
cd scripts/feishu-bot
npm run discover       # = FEISHU_DISCOVER=1 node src/index.mjs
```

此模式不做任何过滤，把每条收到的事件（`chat_id` / `open_id` / `thread_id` / 类型 / 文本预览）打到 stdout。
在目标群里随便发一条消息，从日志抄出 ID 填进 `.env`，然后退出、正常 `npm start` 重启。

---

## 5. 故障排查

| 现象                                        | 排查                                                          |
| ------------------------------------------- | ------------------------------------------------------------- |
| 启动即退出 `missing FEISHU_APP_ID / SECRET` | `.env` 没填或路径不对（必须是 `lool.work/.env`）              |
| 启动即退出 `missing FEISHU_CODEX_CHAT_ID`  | 没配群 ID；用 discover 模式找                                 |
| 群里发消息没反应                            | ① 不在「话题」里发的（必须用话题）② chat_id 配错 ③ 进程没在跑 |
| 回复 `Codex exit N`                        | 本机 `codex` CLI 报错；`CODEX_BIN` 路径或登录态检查         |

判断进程是否在跑 / 最近是否活跃：

```bash
ps aux | grep 'feishu-bot/src/index.mjs' | grep -v grep   # 在跑会有一行
stat -f '%Sm' scripts/feishu-bot/sessions.json            # 最近会话时间
```

读取某个群的历史消息（不靠 bot，直接打飞书 API，调试用）：

```bash
cd /Users/lucas/code/DTCS && set -a && . ./lool.work/.env && set +a
TOKEN=$(curl -s -X POST 'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal' \
  -H 'Content-Type: application/json' \
  -d "{\"app_id\":\"$FEISHU_APP_ID\",\"app_secret\":\"$FEISHU_APP_SECRET\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["tenant_access_token"])')
curl -s "https://open.feishu.cn/open-apis/im/v1/messages?container_id_type=chat&container_id=<chat_id>&sort_type=ByCreateTimeDesc&page_size=20" \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

---

## 6. 文件清单

```
scripts/feishu-bot/          # 整个目录 gitignored
├─ src/index.mjs             # 全部逻辑（单文件）
├─ package.json              # start / discover 脚本；依赖 @larksuiteoapi/node-sdk
├─ .env.example              # 说明：变量实际写在 lool.work/.env
├─ sessions.json             # 运行时生成：thread → Codex session + 累计用量
├─ topics/                   # 运行时生成：每话题一个 .json 记录 + INDEX.md 状态总览
├─ tmp/                      # 运行时生成：下载的图片附件（ Codex agent 查看）
└─ node_modules/             # npm/bun install 生成
```

> 历史：早期版本还支持 image 群（fal MCP 文生图）和 b03 群（cwd 切到另一仓库），2026-05 精简为只服务 `FEISHU_CODEX_CHAT_ID` 一个群，相关代码与 `fal-mcp.json` 已删除；同时去掉了发送者白名单（`FEISHU_ALLOWED_OPEN_ID`），群成员都可触发。

---

## 附录：恢复发送者白名单

当前任何群成员都能触发 bot。若要改回「只允许某人」：

1. `.env` 加 `FEISHU_ALLOWED_OPEN_ID=ou_...`（用 discover 模式找 open_id）。
2. `src/index.mjs` 在 dispatcher 的 `chatId !== FEISHU_CODEX_CHAT_ID` 判断之后加回：
   ```js
   if (openId !== process.env.FEISHU_ALLOWED_OPEN_ID) {
     console.log(`[skip] sender ${openId} not in allowlist`);
     return;
   }
   ```
3. 重启进程。
