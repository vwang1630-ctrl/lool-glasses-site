---
name: feishu-bot-check
description: 体检 feishu-bot 本机长驻进程的整体健康度——进程状态 / 最近日志 / 话题处理总览 / 残留 worktree / claude/feishu-* 分支现状 / sessions.json 与本地 Codex jsonl 的命中率。只读操作，不动任何东西。触发词：「看 feishu-bot 状态」「飞书 bot 现在怎么样」「查 feishu-bot 健康度」「feishu-bot 体检」「飞书 bot 有没有遗留」。
---

# feishu-bot-check — feishu-bot 健康体检

只读体检 feishu-bot 本机长驻进程的整体状态。**绝不修改任何文件 / git 状态 / 进程**——只是采集 + 报告。要重启进程见 [`feishu-bot-restart`](../feishu-bot-restart/SKILL.md)，要理解工作流见 [`feishu-codex-skill`](../feishu-codex-skill/SKILL.md)。

按下面 6 段顺序逐项跑、逐项报告。最终输出一个结构化的体检摘要。

## 1. 进程状态

```bash
PID=$(lsof /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log 2>/dev/null | awk 'NR==2 {print $2}')
if [ -z "$PID" ]; then
  echo "STATUS: DOWN — no process holds the log file"
else
  ps -p "$PID" -o pid,ppid,etime,command
fi
```

关注：

- 有没有 PID（没 PID = bot 没在跑，整个体检后面几段没意义，直接报 DOWN 并提示用 `/feishu-bot-restart`）
- PPID 应该是 1（被 launchd 收养）。不是 1 → 进程还挂在某个 shell 下，shell 死了 bot 也会死
- ETIME 越长越好（说明稳定）

## 2. 日志近况

```bash
echo "=== log size ==="
stat -f "%z bytes, mtime %Sm" /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log
echo ""
echo "=== last 30 lines ==="
tail -30 /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/feishu-bot.log
```

关注：

- 末尾应有 `WSS started` + `[ws] ws client ready`（之后没出现新的 disconnect 错误）
- 大量 `[ws] reconnect` 反复出现 = 长连接不稳，可能 secret / 网络问题
- `codex exit N` / `parse codex output failed` = skill 跑挂了
- mtime 太久没更新 = 没活动（群里没消息很正常；如果你刚发了消息但 log 没动 = 异常）

## 3. 话题处理总览

```bash
INDEX=/Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/topics/INDEX.md
if [ -f "$INDEX" ]; then
  echo "=== topics/INDEX.md (head 60) ==="
  head -60 "$INDEX"
  echo ""
  echo "=== 状态统计 ==="
  for s in 处理中 待处理 已完成 出错; do
    n=$(ls /Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/topics/*.json 2>/dev/null \
        | xargs -I{} sh -c "grep -l '\"status\": \"$s\"' {}" 2>/dev/null | wc -l | tr -d ' ')
    echo "  $s: $n"
  done
else
  echo "no INDEX.md (topics dir empty)"
fi
```

关注：

- **"处理中"如果大于 0 而且不是你刚发了消息** → 可能有卡死的轮次（队列锁住，新消息进不来）
- "出错"较多 → 看具体哪些话题，是不是同一个 bug 反复触发
- INDEX 的最近几条是最近的处理记录，可以直接看到 bot 在干什么

## 4. 残留 worktree 检查（应该是 0）

按 [`feishu-codex-skill`](../feishu-codex-skill/SKILL.md) 的生命周期，**每条消息处理完都会删 worktree**，所以正常情况下应该看不到任何 `lool.work-claude-feishu-*` 残留。

```bash
echo "=== git worktree list ==="
git -C /Users/lucas/code/DTCS/lool.work worktree list

echo ""
echo "=== sibling claude-* dirs（git 可能不知道的孤儿目录）==="
ls -d /Users/lucas/code/DTCS/lool.work-claude-* 2>/dev/null || echo "  (none)"
```

关注：

- worktree list 里**只应该有主 checkout 一行**（`/Users/lucas/code/DTCS/lool.work` [main]）
- 出现任何 `lool.work-claude-feishu-*` 行 = 上一轮异常没清，**或者**当前正有一条消息在处理。判断方法：拿 worktree 路径里的 thread id 去 `topics/<id>.json` 看状态——状态是"处理中"才正常，其他都是泄漏，需要手动清

## 5. claude/feishu-\* 分支现状

按工作流：

- 出口 A（完成上线）→ branch 应该被删（本地 + 远程都没）
- 出口 B（中途保留）→ branch 保留在 origin，下次同 thread 来消息时复用
- 出口 C（纯问答）→ branch HEAD == main 时被删

```bash
echo "=== 本地 claude/feishu-* 分支 ==="
git -C /Users/lucas/code/DTCS/lool.work branch --list 'claude/feishu-*' || echo "  (none)"

echo ""
echo "=== 远程 origin/claude/feishu-* 分支 ==="
git -C /Users/lucas/code/DTCS/lool.work branch -r --list 'origin/claude/feishu-*' || echo "  (none)"

echo ""
echo "=== 这些 branch 是否已合并到 main? ==="
for b in $(git -C /Users/lucas/code/DTCS/lool.work branch -r --list 'origin/claude/feishu-*' | sed 's/^ *//'); do
  if git -C /Users/lucas/code/DTCS/lool.work merge-base --is-ancestor "$b" \
       /Users/lucas/code/DTCS/lool.work/.git/refs/heads/main 2>/dev/null \
     || git -C /Users/lucas/code/DTCS/lool.work merge-base --is-ancestor "$b" main 2>/dev/null; then
    echo "  MERGED   $b"
  else
    echo "  WIP      $b"
  fi
done
```

关注：

- 每个 `origin/claude/feishu-<threadId>` 都应对应一个"出口 B 还没收尾"的话题（同 thread 下次消息进来时会拿来续）
- `MERGED` 状态的分支 = 应该已经被清掉但漏了。可以 `git push origin --delete claude/feishu-<id>` 手动清
- 数量太多（>10）= 大量话题处在"中途"状态没收尾，要看具体话题为什么没推进

## 6. sessions.json 与本地 Codex / Claude jsonl 的命中率

context 实际保存在 CLI 本地：Codex 在 `~/.codex/sessions/YYYY/MM/DD/rollout-...<sessionId>.jsonl`，Claude 在 `~/.claude/projects/-Users-lucas-code-DTCS-lool-work/<sessionId>.jsonl`。jsonl 丢了 = resume 会失败。bot 有 fallback（resume 失败自动起新 session），所以这不致命，但**命中率太低意味着大量旧话题再来消息时会丢上下文**。

```bash
python3 <<'EOF'
import glob, json, os
sessions_path = '/Users/lucas/code/DTCS/lool.work/scripts/feishu-bot/sessions.json'
codex_dir = os.path.expanduser('~/.codex/sessions')
claude_dir = os.path.expanduser('~/.claude/projects/-Users-lucas-code-DTCS-lool-work')
try:
    d = json.load(open(sessions_path))
except FileNotFoundError:
    print('sessions.json missing — bot not yet run')
    raise SystemExit

def ids_for(v):
    if isinstance(v, str):
        return {'legacy': v}
    ids = dict(v.get('sessionIds') or {})
    if v.get('sessionId') and not ids:
        ids['legacy'] = v['sessionId']
    return ids

stats = {
    'codex': {'total': 0, 'hit': 0, 'miss': 0, 'null': 0, 'miss_list': []},
    'claude': {'total': 0, 'hit': 0, 'miss': 0, 'null': 0, 'miss_list': []},
}
for tid, v in d.items():
    ids = ids_for(v)
    for agent in ('codex', 'claude'):
        sid = ids.get(agent) or ids.get('legacy')
        stats[agent]['total'] += 1
        if not sid:
            stats[agent]['null'] += 1
            continue
        if agent == 'codex':
            found = glob.glob(os.path.join(codex_dir, '**', f'*{sid}.jsonl'), recursive=True)
        else:
            found = [os.path.join(claude_dir, f'{sid}.jsonl')] if os.path.exists(os.path.join(claude_dir, f'{sid}.jsonl')) else []
        if found:
            stats[agent]['hit'] += 1
        else:
            stats[agent]['miss'] += 1
            stats[agent]['miss_list'].append((tid, sid))
print(f'sessions.json: {len(d)} threads')
for agent, s in stats.items():
    print(f'{agent}:')
    print(f'  with sessionId:  {s["total"] - s["null"]}')
    print(f'  jsonl available: {s["hit"]}')
    print(f'  jsonl missing:   {s["miss"]}')
    print(f'  sessionId=null:  {s["null"]}')
    if s['miss_list'][:3]:
        print('  miss samples:')
        for t, sid in s['miss_list'][:3]:
            print(f'    {t} -> {sid}')
EOF
```

关注：

- 命中率 >80% = 健康；<50% = 大量上下文丢失，bot resume fallback 频繁触发（功能不挂，但用户体感"上次说过的事它忘了"）
- `sessionId=null` 一般是空记录，可忽略

## 输出格式

跑完上面 6 段后，**汇总一个结构化体检报告**，建议格式（一律简体中文）：

```
# feishu-bot 体检报告

## 进程
- PID / PPID / 运行时长 / 状态

## 日志
- 最后活动时间 + 关键告警（如果有）

## 话题状态
- 处理中 X / 待处理 X / 已完成 X / 出错 X

## Worktree 残留
- (none) 或 列出每条 + 对应 thread 状态

## Branch 残留
- 本地 X 条 / 远程 X 条 / 已合并未清 X 条 / 真 WIP X 条

## Session 命中率
- X / Y (Z%)

## 整体结论
- 一句话评估（健康 / 有问题，问题点）
- 如果有可清理项 / 需要重启 / 等等，给出建议（不要自动跑）
```

**不要在体检里改任何东西**——只报告，决定怎么处理交给用户。如果用户看完决定要清理 / 重启，他们会下一步明确说。
