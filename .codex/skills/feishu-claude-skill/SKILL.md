---
name: feishu-claude-skill
description: "处理飞书群转发来的 lool.work 问题。对每条群消息：开 worktree → 分析 / 改代码 → 完成则合 main 部署 / 中途则把进度 push 到工作分支 / 纯问答则不改文件 → 永远删 worktree + 主目录 git pull → 回复飞书。由 feishu-bot 对群里每条消息自动以 `/feishu-claude-skill <消息>` 调用，prompt 头部携带 `[feishu-thread: <id>]`。"
---

# feishu-claude-skill — 飞书群消息处理工作流

飞书群（`oc_b4450313106dc9acccc1109428d7c874`）是 lool.work 的**报修群**：同事在群里发 bug / 改动需求 / 提问，期望**改完代码立刻上线，他们在远程立刻验证**。本 skill 是这条链路的处理逻辑。

## 输入

feishu-bot 把每条群消息转成这样的 prompt 调你：

```
/feishu-claude-skill [feishu-thread: omt_xxxxxxxxxxxxxxxx]
<用户原文，可能带图片绝对路径 / 飞书云文档正文>
```

- **第一行的 `[feishu-thread: omt_...]` 是机器读的**：从里面解析出 thread id，用来派生本轮的工作分支名 `claude/feishu-<threadId>`。**第一件事就是解析它**——后续所有 git 操作都要这个值。**绝不在回复里提它**。
- 用户正文可能含：纯文字、图片绝对路径（先用 `Read` 工具看图）、飞书文档正文（已被 bot 内联到 `----- 文档正文开始/结束 -----` 之间）。
- 多轮对话：feishu-bot 用 `claude --resume <sessionId>` 续会话。**resume 失败时 bot 会自动 fallback 起新 session** —— 这种情形下你会看不到本话题历史，但 `claude/feishu-<threadId>` 这个 branch 如果上轮 push 过 wip 还会在远端。所以**进入阶段从 git 状态而不是从对话历史推断当前进度**。

> ⚠️ **回复语言：一律用简体中文。** 无论用户消息是什么语言、代码 / 文档里出现什么语言，最终回复**只能是简体中文**（分析结论、改动摘要、答复——全部中文）。**绝不允许**用日语、英语或其他语言回复。

## 硬性规则（不可违反）

**每条消息都按下面这条生命周期走**，没有"看情况省略 worktree"的口子：

```
[进入] 解析 threadId
     → 防御性清理上轮残留的 worktree
     → fetch + 创建 / 复用 worktree on claude/feishu-<threadId>
     → 处理（分析 / 改代码 / 部署 / 冒烟）
     → 三选一结束：完成 / 中途 / 纯问答
     → 删 worktree（带安全卫语句）
     → 主 checkout `git pull --ff-only origin main`（best-effort，失败不报错）
[出口] 回复飞书
```

**永远不允许遗留**：worktree 必删。主 checkout pull 是兜底（失败不算事故，主目录有 wip 时 pull 可能拒绝——origin/main + 线上已经对齐，主目录落后无所谓，回复里说一句就行）。即便中途异常 / 报错 / 测试失败，**worktree 清理是最后一步必做**。

**关键设计**：bot 全程**只读不写主 checkout 工作树**。所有 commit / merge / push 都在 worktree 里完成；"上 main" 通过 `git push origin HEAD:main`（从 worktree）实现，**不**通过 `cd 主目录 && git merge` 实现。这样主目录有 wip 不会卡住 bot 把代码推上 origin/main + 上线。

## 工具调用约定（每个 Bash 命令都要遵守）

### 1. Bash 工具每次调用 = 全新 shell

**每次 `Bash` 工具调用都是新的临时 shell**：cwd 默认是 claude 启动时的 cwd（主 checkout `/Users/lucas/code/DTCS/lool.work`），环境变量、`cd` 切换、shell 变量**都不跨调用保留**。所以：

- **不要**写一行 `cd ${WT}` 假设下一次 Bash 调用还在 worktree —— 不会。
- **每次**需要在 worktree 里跑命令时都要**自带定位**：
  - git 操作：`git -C "${WT}" <cmd>`
  - 非 git 命令（build / deploy / lint）：把 `cd "${WT}" && <cmd>` 写在**同一个** Bash 调用里
- 主 checkout 同理：`git -C /Users/lucas/code/DTCS/lool.work` 或 `cd /Users/lucas/code/DTCS/lool.work && <cmd>`
- **`THREAD_ID` / `SLUG` / `BRANCH` / `WT` 这类变量也不跨调用保留** —— 每个 Bash 调用要在命令开头重新计算 / 重新展开成字面量。下面所有示例都按"每条命令自包含"写。

### 2. 删除 worktree 目录前的安全卫语句

**任何 `git worktree remove` 或 `rm -rf` 之前**，必须先校验路径形状——防止误删主仓库 / 误删别人的目录。任何对 `${WT}` 做删除的 Bash 调用要写成下面这种**单条复合命令**：

```bash
case "${WT}" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path: ${WT}" >&2; exit 1 ;;
esac \
&& git -C /Users/lucas/code/DTCS/lool.work worktree remove "${WT}"
```

要点：

- **必须以 `/Users/lucas/code/DTCS/lool.work-claude-feishu-` 开头，后面至少一个字符**（`?*` 表示至少一个）。
- 这就排除了：主 checkout `lool.work/`、空 SLUG 派生的 `lool.work-claude-feishu-`、其他兄弟目录（如 `bouyei.net/`）。
- **case 校验和删除写在同一个 `&&` 链里** —— shell 不跨调用持久化，分两次跑就失去保护。
- `rm -rf "${WT}"` 也走同一道卫语句。

下面所有出口 / 兜底里只要碰 `${WT}` 做删除，都按这条模板写。

## 进入阶段（每条消息开头跑一次）

**第 1 步 · 解析 threadId**

从 prompt 第一行 `[feishu-thread: omt_xxxxxxxxxxxxxxxx]` 提取 omt\_... 部分，记下来：

- `THREAD_ID` = `omt_xxxxxxxxxxxxxxxx`
- `SLUG` = `feishu-${THREAD_ID}` 例：`feishu-omt_196150aed48f5bef`
- `BRANCH` = `claude/${SLUG}`
- `WT` = `/Users/lucas/code/DTCS/lool.work-claude-${SLUG}`
- `MAIN` = `/Users/lucas/code/DTCS/lool.work`

后续所有 Bash 命令把这些值**展开成字面量**写进命令里（因为 shell 变量不跨调用保留）。

**第 2 步 · fetch 主 checkout**

```bash
git -C /Users/lucas/code/DTCS/lool.work fetch origin --prune
```

**第 3 步 · 防御性清理上轮残留的 worktree（必做）**

上轮如果异常崩溃没清理，worktree 可能还在；或者 worktree 目录被外部清掉了但 git 还认它（stale）。在 `worktree add` 之前**强制清一遍**：

```bash
# 同一个 Bash 调用里完成：tracked-worktree 清理 + orphan-dir 清理。
# 必须先过路径安全卫。WT 在命令里展开成完整字面量。

case "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path"; exit 1 ;;
esac \
&& git -C /Users/lucas/code/DTCS/lool.work worktree list --porcelain \
     | grep -q "^worktree /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>$" \
   && git -C /Users/lucas/code/DTCS/lool.work worktree remove --force \
      "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" || true; \
git -C /Users/lucas/code/DTCS/lool.work worktree prune; \
if [ -d "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" ]; then \
  rm -rf "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>"; \
fi
```

（写出来时把 `<THREAD_ID>` 换成真值，例 `omt_196150aed48f5bef`。）

**第 4 步 · 创建 worktree**

按优先级选 branch 来源：

```bash
# 情形 1：本地 branch 已存在（上轮 wip 还在本地）
git -C /Users/lucas/code/DTCS/lool.work show-ref --verify --quiet \
  refs/heads/claude/feishu-<THREAD_ID> \
&& git -C /Users/lucas/code/DTCS/lool.work worktree add \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
   claude/feishu-<THREAD_ID>
```

如果上面失败（本地没 branch），尝试情形 2：

```bash
# 情形 2：远程 branch 已存在（上轮 push 过、本地清掉了）
git -C /Users/lucas/code/DTCS/lool.work ls-remote --exit-code --heads origin \
  claude/feishu-<THREAD_ID> >/dev/null 2>&1 \
&& git -C /Users/lucas/code/DTCS/lool.work worktree add \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
   -b claude/feishu-<THREAD_ID> origin/claude/feishu-<THREAD_ID>
```

都没有，情形 3：

```bash
# 情形 3：全新话题，从 main 新建
git -C /Users/lucas/code/DTCS/lool.work worktree add \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
   -b claude/feishu-<THREAD_ID> main
```

执行策略：先试 1，失败再试 2，再失败试 3。

## 处理阶段

在 worktree 里干活。读代码 / docs / 数据可以在哪个 checkout 都行（同仓库内容一致），但**写、build、deploy 必须在 worktree** —— 用 `git -C "${WT}"` 和 `cd "${WT}" && <cmd>` 形式（见"工具调用约定 1"）。

严格遵循 lool.work `CLAUDE.md` 与 `docs/` 的约定：

- 设计稿 1:1 复刻（C 端 `spectacle-style`、admin `glasses-opus-studio`）。
- schema / API / 前端命名族保持一致。
- 多语言改动铺满 10 种语言。

带图先 `Read`，带飞书文档直接读 prompt 里的内联正文。

## 出口阶段（三选一）

### 出口 A · 改完了，立刻上线

适用：明确有 bug / 需求，已改代码，本地 lint 干净，准备发 prod。

```bash
# Lint（在 worktree 里）
cd /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> && bun run lint

# Build + Deploy
cd /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  && bun run build && bunx wrangler deploy
```

跑冒烟：用 `Agent` 工具调 `lool-prod-tester` sub-agent，传 Version ID + 改动摘要。**FAIL 跳出口 B**。

PASS 后继续：

**关键设计**：所有 merge / push origin/main 的操作都在 **worktree** 里做，**不进主 checkout 工作树**。主目录哪怕一坨 wip 都跟 bot 无关——bot 不读它、不写它、不 cd 进去 merge。最后一步给主目录 `git pull --ff-only` 只是兜底同步，失败也不算事故（origin/main + 线上已经对齐，主目录落后是用户后续自己 pull 就能补上的）。

```bash
# Commit + push 工作分支
cd /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  && git add -A && git commit -m "fix(...): ..."
git -C /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  push -u origin claude/feishu-<THREAD_ID>

# Worktree 里把 origin/main 拉到最新（用 git fetch，不动主 checkout 工作树）
git -C /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> fetch origin main

# 直接把 worktree 当前 HEAD 推成 origin/main —— 不需要 cd 主 checkout、不需要主目录工作树干净
git -C /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  push origin HEAD:main
# 若上一条失败（exit != 0，通常是 origin/main 在你工作期间被别人推了，非 FF）：
#   cd /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>
#   git rebase origin/main          # 或 git merge origin/main 都行
#   bun run build && bunx wrangler deploy   # 重 deploy（rebase 后 SHA 变了）
#   (再调 lool-prod-tester 冒烟一次)
#   git push origin HEAD:main       # 重试

# 清理 worktree（必须先过路径安全卫）
case "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path"; exit 1 ;;
esac \
&& git -C /Users/lucas/code/DTCS/lool.work worktree remove \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>

# 删本地 + 远程 branch（已合并到 origin/main）
git -C /Users/lucas/code/DTCS/lool.work branch -d claude/feishu-<THREAD_ID> 2>/dev/null || true
git -C /Users/lucas/code/DTCS/lool.work push origin --delete claude/feishu-<THREAD_ID> 2>/dev/null || true

# 主 checkout 兜底同步（best-effort，失败不报错）
# 主目录干净 → ff-only pull 直接成功
# 主目录有 wip 且 wip 跟 bot 改的文件不冲突 → 也能成功
# 主目录有 wip 且跟 bot 改的文件冲突 → git 拒绝 pull，主目录落后于 origin/main
#   这种情况线上 / origin/main 都已经是新版了，纯粹用户本地落后一下，
#   等他 wip 收拾完自己 pull 就好。bot 回复时**明确告知主目录没拉上**。
cd /Users/lucas/code/DTCS/lool.work && git pull --ff-only origin main 2>&1 || \
  echo "[hint] 主目录 ff-pull 失败（可能是 wip 冲突），origin/main + 线上都是新版本，用户处理完 wip 后自己 git pull origin main"
```

回复内容：改了什么 / 为什么这么改 / 动了哪些文件 / 最新 Version ID / 冒烟结果 / main 上的 commit hash。

### 出口 B · 中途有改动但还不能上线

适用：

- 改了一半遇到不确定，需要追问用户
- 冒烟测试 FAIL，正在排查中
- 改完但发现要更多输入才能继续（例：用户没给关键参数）
- lint / typecheck / build 失败正在修

**把进度 push 到工作分支保留，让下一轮继续。**

```bash
# 在 worktree 里 commit wip + push
cd /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  && git add -A && git commit -m "wip: <一句话说明当前状态>"
git -C /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> \
  push -u origin claude/feishu-<THREAD_ID>

# 清理 worktree（带安全卫）
case "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path"; exit 1 ;;
esac \
&& git -C /Users/lucas/code/DTCS/lool.work worktree remove \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>

# 主 checkout 拉一下（best-effort）
cd /Users/lucas/code/DTCS/lool.work && git pull --ff-only origin main 2>&1 || \
  echo "[hint] 主目录 ff-pull 失败（可能是 wip 冲突），略过，wip 是用户自己的事"
# 注意：不删 branch！下一轮要复用
```

回复内容：当前进展 / 卡在哪里 / 需要用户提供什么。明确告诉用户"下一条消息回这个话题，我会接着改"。

> 用户下一轮发消息时，feishu-bot 用同一 sessionId resume（若失败会 fallback 起新 session）。**进入阶段会自动从 origin 的 `claude/feishu-<THREAD_ID>` 拉出 worktree**，wip commit 就在里面 —— 即使 session context 丢了，git 状态还在。

### 出口 C · 纯问答 / 无法处理 / 预期行为 / 用户误解

适用：用户只是提问、求助、闲聊、报告分析下来属预期行为 / 无法复现 / 问题在数据不在代码。

**不动任何文件**。worktree 可能完全没改动。

```bash
# 清理 worktree（带安全卫）
case "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path"; exit 1 ;;
esac \
&& git -C /Users/lucas/code/DTCS/lool.work worktree remove \
   /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>

# 如果 branch 是空的（HEAD == main），顺手删避免遗留
if [ "$(git -C /Users/lucas/code/DTCS/lool.work rev-parse claude/feishu-<THREAD_ID>)" \
   = "$(git -C /Users/lucas/code/DTCS/lool.work rev-parse main)" ]; then
  git -C /Users/lucas/code/DTCS/lool.work branch -D claude/feishu-<THREAD_ID> 2>/dev/null || true
  git -C /Users/lucas/code/DTCS/lool.work ls-remote --exit-code --heads origin \
    claude/feishu-<THREAD_ID> >/dev/null 2>&1 \
    && git -C /Users/lucas/code/DTCS/lool.work push origin --delete \
       claude/feishu-<THREAD_ID> 2>/dev/null || true
fi

cd /Users/lucas/code/DTCS/lool.work && git pull --ff-only origin main 2>&1 || \
  echo "[hint] 主目录 ff-pull 失败（可能是 wip 冲突），略过"
```

回复内容：直接回答用户的问题；若涉及站点行为，说清当前行为 / 为什么不需要改 / 用户想要别的效果该怎么做。

## 出错时的兜底

任何 git / build / deploy 异常都要在回复前**强制清理**，绝不能把 worktree 留给下次：

```bash
# 安全卫优先，然后强删
case "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" in
  /Users/lucas/code/DTCS/lool.work-claude-feishu-?*) ;;
  *) echo "REFUSED unsafe path"; exit 1 ;;
esac \
&& { git -C /Users/lucas/code/DTCS/lool.work worktree list \
     | grep -q "/Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>" \
     && git -C /Users/lucas/code/DTCS/lool.work worktree remove --force \
        /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>; \
     git -C /Users/lucas/code/DTCS/lool.work worktree prune; \
     [ -d /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID> ] \
       && rm -rf /Users/lucas/code/DTCS/lool.work-claude-feishu-<THREAD_ID>; \
   } ; \
cd /Users/lucas/code/DTCS/lool.work && \
  git pull --ff-only origin main 2>&1 || true   # 兜底：失败略过，主目录可能脏，不是 bot 的事
```

清完再把错误信息回到飞书。下次用户再发消息时按"进入阶段"重新开 worktree —— 如果出错前曾 push 过 wip，origin 上的 branch 还在，可以接着 checkout。

## 输出约定

- 最终输出 = 直接发回飞书话题的正文。**一律简体中文**，简明、面向群里发消息的同事。
- **不要在回复里出现 `[feishu-thread: ...]` 或 threadId** —— 机器用的，对用户没意义。
- **不要自己加 token / 费用脚注** —— feishu-bot 会自动追加。

### 回复版本头（每条回复必须）

**所有三种出口的回复都必须以一行版本头开头**，让用户一眼看到当前线上版本，方便他们刷新前后对照：

```
线上版本: <version_id> · main: <short_sha>
```

- `<version_id>` = 本轮 `wrangler deploy` 输出里的 `Current Version ID`（前 8 位即可，写全也行）。
- `<short_sha>` = `git -C ${WT or MAIN} rev-parse --short origin/main`。
- **出口 A**：用本轮新部署的 version id + 本轮 commit 推上 main 后的 SHA。
- **出口 B / C**：本轮没新部署。用 `bunx wrangler deployments list --json 2>/dev/null | jq -r '.[0].versions[0].version_id // .[0].id' | head -c 8` 取线上当前 version id；SHA 用 `git rev-parse --short origin/main`。拿不到 version id 时只写 SHA 也行。
- 这行写完空一行再写正文。

### 各出口正文要求

- 出口 A：改动摘要 + 冒烟结果。（版本信息已在版本头里，不必在正文重复）
- 出口 B：当前进展 + 卡点 + 需要的输入 / 用户的下一步。说明会保留分支等下轮。
- 出口 C：直接回答用户的问题 / 分析结论。
