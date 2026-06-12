---
name: lool-fix-bug
description: 修复 lool.work 线上或用户可见 bug 的默认闭环流程。触发词：「有问题」「bug」「坏了」「不对」「修一下」「太小了」「移动端不对」「线上问题」。必须先在独立 worktree 下执行修复；修完后默认合并到 main，并继续走 lool-deploy 的 commit → build → deploy → push → smoke 流程，除非 Lucas 明确说不要上线。
---

# lool-fix-bug

用于 lool.work 的线上/用户可见问题修复。用户指出 bug、视觉问题、交互问题、生产异常或明确要求“修一下”时触发。

## 默认结论

如果 Lucas 报了一个问题并要求修改，修完后默认要上线。不要停在 worktree、diff 或本地验证，除非 Lucas 明确说“先别部署”“只给方案”“不要提交”。

## 强制前提

修复工作必须在独立 worktree 下执行，不能直接在主 checkout 改业务代码或 skill。主 checkout 只用于最后合并、build、deploy、push 和 smoke。

开始前：

1. 在主 checkout 读取 `git status --short` 和 `git worktree list`。
2. 基于当前 `main` 创建独立 worktree 和分支，例如 `../lool.work-fix-<short-topic>`。
3. 在该 worktree 内完成分析、修改、验证和 commit。
4. 如果主 checkout 已经有 Lucas 的 dirty 文件，保持不动；不要为了修 bug 去清理或覆盖它们。

## 流程

1. 在独立 worktree / feature branch 修复，避免污染主 checkout。没有 worktree 就先创建；不要跳过。
2. 只改与本 bug 直接相关的文件；不要顺手重构。
3. 做最小有效验证：
   - 代码/样式小改：至少检查 touched file 的 formatter/lint。
   - UI 改动：尽量用浏览器移动/桌面视口验证；若本地环境阻塞，要说明具体原因。
   - 涉及订单、支付、D1、后台流程：按风险扩大验证。
4. commit 本轮改动，commit message 用 Conventional Commit，通常是 `fix: ...`。
5. 合并到主 checkout 的 `main`。优先 fast-forward；如主 checkout 有无关 dirty 文件，不要改动或提交它们。
6. 立即触发 `lool-deploy`：commit 必须已经在 build 之前完成，然后 build → deploy → push → smoke。
7. 最终回复只在部署和 smoke 结束后说“已上线”。如果 deploy/smoke 阻塞，明确说停在哪一步和原因。

## 注意

- `lool-deploy` 的顺序高于一切：commit → build → deploy → push → smoke。
- 不要把本轮之前已经 dirty 的文件混进 commit。
- 如果 Lucas 明确要求创建/更新 skill，默认放到 `.codex/skills/`。
