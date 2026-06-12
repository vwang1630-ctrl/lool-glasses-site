---
name: feishu-bot-restart
description: 查找并重启本机 feishu-bot 长驻进程（scripts/feishu-bot/，本地不入库的运维工具）。触发词：「重启 feishu-bot」「飞书 bot 没反应」「feishu-bot 在跑吗」「重启飞书机器人」。也用于先排查再决定要不要重启的场景。
---

# feishu-bot-restart — 查找 + 重启 feishu-bot

`scripts/feishu-bot/` 是本机长驻 Node 进程，把飞书群消息转给 `codex` CLI 跑
[`feishu-codex-skill`](../feishu-codex-skill/SKILL.md)。背景详见
[`docs/feishu-bot.md`](../../../docs/feishu-bot.md)。

## 关键事实（影响排查方式）

- 进程是 `node src/index.mjs`，**命令行里没有 `feishu` 字样**——`ps aux | grep feishu` 找不到它，`pgrep -f feishu` 也找不到。
- 用 `nohup … &` 起的，**PPID = 1**（脱离终端，由 launchd 收养），不是某个 shell 的子进程。
- stdout/stderr 全部重定向到 `scripts/feishu-bot/feishu-bot.log`——**这就是定位它最可靠的锚点**。
- 没有 launchd / systemd / tmux 自动重启。挂了就是挂了，得手动起。

## 步骤

### 1. 找到当前进程（如果在跑）

用日志文件作为锚点（最可靠，不依赖 argv 内容）：

```bash
lsof /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log 2>/dev/null \
  | awk 'NR>1 {print $2}' | sort -u
```

- 输出 PID（可能两行同一 PID，因为 fd 1 和 fd 2 都指向该文件）→ **在跑**
- 没输出 → **没在跑**，跳到步骤 3 直接启动

可选验证（看运行时长 / 完整命令）：

```bash
ps -p <PID> -o pid,ppid,etime,command
```

### 2. 优雅停掉旧进程

```bash
kill <PID>            # SIGTERM；bot 会优雅关 WebSocket 后退出
sleep 2
lsof /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log 2>/dev/null \
  || echo "OLD PROCESS GONE"
```

仍在 → 再等几秒；还在就 `kill -9 <PID>`（极少需要）。

### 3. 启动新进程（screen 后台会话）

```bash
screen -S feishu-bot -X quit 2>/dev/null || true
screen -dmS feishu-bot zsh -lc \
  'cd /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot && node src/index.mjs >> feishu-bot.log 2>&1'
```

要点：

- 使用 detached `screen`，避免 Codex 工具会话结束时清理掉后台子进程。
- `screen -ls` 应该能看到 `feishu-bot` detached session。
- **`>>` 追加，不是 `>` 覆盖**——保留历史日志（topics/sessions 状态可以丢，但日志里有用户问题原文，别冲掉）。
- 不要用 `npm start` —— 那样 ps 里多一层 `npm` 父进程，没必要。
- 如果 `screen` 不存在，先安装或改用另一种真正独立的进程管理器；单纯 `nohup ... &` 在 Codex 工具会话里可能会被清理。

### 4. 验证起来了

```bash
sleep 3
lsof /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log 2>/dev/null \
  | awk 'NR>1 {print "running pid:", $2}' | sort -u
tail -15 /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log
```

成功的标志（日志尾巴里）：

```
[feishu-bot] loaded N thread session(s)
[feishu-bot] loaded N topic record(s)
[feishu-bot] WSS started — waiting for messages…
[info]: [ '[ws]', 'ws client ready' ]
```

`ws client ready` 出现才算真正连上飞书长连接，可以收消息了。

### 5. 报告给用户

一句话：旧 PID → 新 PID，运行时长（若旧进程还在跑），日志最后一行是 `ws client ready`。

## 常见失败情形

- `missing FEISHU_APP_ID / SECRET / FEISHU_CODEX_CHAT_ID` —— `lool.work/.env`（**不是** `scripts/feishu-bot/.env`）没填。旧变量 `FEISHU_CLAUDE_CHAT_ID` 仍兼容。
- 启动后没出现 `ws client ready`，只反复 `[ws] reconnect` —— 飞书应用 secret 失效 / 网络问题。看 log 里完整错误。
- `node: command not found` —— 当前 shell 没加载 nvm 环境。要求 Node ≥ 22.13，可先 `source ~/.nvm/nvm.sh && nvm use 22.13.0` 再起。

## 不要做

- 不要 `kill -9` 起手——会跳过 WebSocket 优雅关闭，飞书侧可能留 stale 连接，影响下次握手。先 SIGTERM。
- 不要清 `sessions.json` / `topics/`——那是每个话题的会话上下文和状态总览，清掉所有历史话题在飞书侧再发消息就开新 Codex session 了，旧上下文丢失。除非用户明确要求重建。
- 不要把日志 `>` 覆盖。用 `>>`。
