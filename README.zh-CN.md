# opencode-compat-ralph

> 不是给 OpenCode 分支用的插件桥，也不是格式转换器。它把 Claude Code 插件的 hook 语义，按 OpenCode 原生事件模型逐个重放。
>
> Unofficial. 与 Anthropic 及 OpenCode 团队均无关联。

`/ralph` 会把同一段 prompt 反复喂回同一个会话，直到模型报告完成、触达迭代上限，或你插话为止。它是 `ralph-loop` 插件里 "Ralph Wiggum" 循环的重写版，不是原文件翻译。

**状态：** 预发布。八个宿主探针已实测并留档于 [docs/probes/](./docs/probes/)。循环核心（M1）与评测集（M2）已就位；源码仓库已公开，尚未发布到 npm。

## 为什么是重写

原版循环是一个 Claude Code `Stop` hook：脚本拦截会话退出并把 prompt 回灌。OpenCode 没有退出拦截、没有 stdin JSON 协议、也没有 JSONL transcript，所以这套机制无法照搬。重写保留行为，替换管线：

| 原版 | 本项目 |
|---|---|
| 声明式 `hooks.json` | TypeScript 插件模块 |
| 拦截会话退出 | 回合结束后补发 |
| Markdown 状态文件配 `sed` 与 `awk` | `ctx.storage`，按会话一条记录 |
| transcript 全文匹配 `<promise>` | 只看正文；promise 必须是最后三个非空行之一的整行内容 |
| 迭代上限默认无限 | `max` 必填 |
| 无预算 | 轮数、token、墙钟三维 |
| 不处理插话 | 一插话即让位 |

## 用法

```
/ralph max=5 promise="RALPH_DONE" <task>
RALPH max=5 <task>
```

- `max` 必填，且至少为 1。
- promise 是 assistant 正文最后三个非空行之一的整行内容；出现 promise 后，可选 `verify` 命令还须退出码为 0。
- 你发新消息时循环暂停，不抢跑。
- `/ralph-cancel` 清理状态。
- 每步一行日志，跑完可以只看日志复原决策顺序；任务正文与 verify 命令仍留在会话记录里。

## 安装（预发布）

- 本地安装是把插件目录拷进 `<project>/.opencode/plugins/`；该目录下每个顶层 `*.ts` 文件都会被当作插件加载。
- 共享模块可以放在子目录（如 `plugins/lib/`）或目录之外；加载器不递归。
- 配置里 `plugin` 指向 `.ts` 文件会被拒绝：`configured plugin path must be a directory`。
- 默认是项目级；全局副本能加载，但暂不推荐。
- 包安装只在作者机器上的 clean-room dry-run 验过（`scripts/clean-room.sh`），未从 npm、也未在干净主机验证。

## 工作原理

```mermaid
flowchart LR
  E["入口<br/>/ralph 或 RALPH max=N"] --> S[("ctx.storage<br/>ralph:sessionID")]
  G["守卫<br/>重入 · 插话 · 预算"] --> J["判定<br/>只取正文 · promise · verify"]
  EV["session.execution.succeeded"] --> G
  S --> G
  J -->|完成| F["FINISHED"]
  J -->|未完成| SEND["下一轮<br/>session.synthetic"] --> S
```

循环集中在一个子系统里；状态机与失败路径见 [docs/subsystems/ralph-loop.md](./docs/subsystems/ralph-loop.md)（英文）。

## 本项目依赖的 OpenCode 事实

以下结论在 OpenCode 2.4.5 上实测，每次升级都需复验：

1. 没有 `session.idle`。回合结束信号是 `session.execution.succeeded`。
2. `ctx.session.context()` 收扁平入参 `{ sessionID }`，不是 V1 client 的嵌套 path。
3. assistant 的正文与 reasoning 在 `content[]` 里混排，只有 `type === "text"` 可参与判定。
4. `ctx.session.synthetic` 发出的消息不会出现在 user 列表里，因此插话以 `session.execution.interrupted` 事件为准，新 user message id 作兜底；`prompt` 兜底发出的消息会出现在 user 列表，循环靠自己附加的标记识别。

## 开发

```
bun test
bun run eval
./scripts/check-docs.sh --dir .
```

仓内文档以英文为准，本文件是译本，不得引入英文 README 里没有的事实。流程、规则与决策都在 `docs/` 下，入口见 [AGENTS.md](./AGENTS.md)。

## 许可

MIT。循环思路来自 Geoffrey Huntley 的 "Ralph Wiggum" 技术；原插件是 Anthropic 以 Apache-2.0 许可发布的 `ralph-loop`，仅测试用的 oracle 移植自它（`NOTICE`、`LICENSE-APACHE`）。