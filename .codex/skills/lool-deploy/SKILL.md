---
name: lool-deploy
description: 部署 lool.work 到生产的标准顺序：commit → build → deploy → push → smoke。强制 commit 在 build 之前，避免 footer SHA 与代码不同步。触发词：「部署」「上线」「deploy lool」「发布到 prod」「ship it」。每次 lool.work 改了代码要推上线都走这个 skill。
---

# lool-deploy — 部署 lool.work 的标准流程

## 唯一一条铁律

**`git commit` 必须在 `bun run build` 之前。**

`vite.config.ts` 在 build 时执行 `git rev-parse --short HEAD` 把 SHA 烤进 `BUILD_GIT_SHA`，footer 拿这个值渲染版本号。如果先 build 再 commit，烤进 bundle 的是上一个 commit 的 SHA，部署上线后 footer 显示的版本号"落后一格"，用户会以为部署没生效（并合理地觉得我蠢）。

历史教训：本会话两次踩了这个坑，用户两次问"我的版本没更新"。不要再有第三次。

## 步骤

### 1. 看清楚要 ship 啥

```bash
git status --short
git diff --stat
```

确认要 commit 的就是这一轮想 ship 的改动。**不要把 session 一开始就 `M …` 的旧文件混进来**（[[auto-deploy-after-edits]] 的 "Commit only the files I authored this round" 规则）。

### 2. Commit（在 build 之前！）

```bash
git add <specific-files>
git commit -m "<feat|fix|refactor|docs>(scope): one-line summary

optional body explaining the why
"
```

如果不在 worktree（直接在主 checkout 工作），目标分支就是 `main`。

### 3. Build

```bash
bun run build
```

build 输出末尾会显示 chunk 大小，没报错就过。这一步会把**当前 HEAD 的 SHA**（也就是刚 commit 出来的那个）烤进 bundle。

### 4. Deploy

```bash
set -a && . ./.env && set +a && bunx wrangler deploy
```

`.env` 里有 `CLOUDFLARE_API_TOKEN`（见 [[cloudflare-single-token]] 的规则），所以要 source 进环境。输出最后一行的 `Current Version ID: <uuid>` 是 Cloudflare 内部的部署版本（**与 git SHA 不是同一个东西**，不要混淆——用户问"footer 上是啥"指的是 git SHA）。

### 5. Push

```bash
git push origin main
```

[[feedback-auto-merge-feature-branches]]：如果是 worktree 上做的，FF / merge 进 main 后也要 push main。

### 6. Smoke

调 `lool-prod-tester` sub-agent，传新 Version ID 和这次改了什么。等单行 `SMOKE: PASS|FAIL N/N — <path>`。

```
Agent(subagent_type: "lool-prod-tester", prompt: "Version <id>, 这次改了 …")
```

PASS → 这次 ship 成立。
FAIL → 看 `test-results/<报告>`，定位修，回 step 2 重来。

## 自检清单

每次跑这个 skill 在脑子里过一遍：

1. ☐ 我有没有先 commit 再 build？
2. ☐ commit 里只有这一轮的改动？
3. ☐ build 没报错？
4. ☐ deploy 输出有 `Current Version ID`？
5. ☐ push 完了？
6. ☐ smoke 跑了，PASS 了？

任何一条没勾，**不要告诉用户"部署完了"**。

## SHA / Version 概念区分

用户经常混用，自己也要清楚：

| 名词                      | 来源                         | 7位形态例                  | 出现在                     |
| ------------------------- | ---------------------------- | -------------------------- | -------------------------- |
| **git short SHA**         | `git rev-parse --short HEAD` | `037beb9`                  | footer 版本号 `v037beb9`   |
| **Cloudflare Version ID** | wrangler deploy 输出         | `10c4d278-...` (UUID 前 8) | wrangler dash / deploy CLI |

用户说"我的版本是 vbf3"——指的是 footer 上的 git SHA。用户说"部署到 04865f5d"——指的是 Cloudflare Version ID。**对话里要用对应词回复，不要把这两个搅成一锅粥**。
