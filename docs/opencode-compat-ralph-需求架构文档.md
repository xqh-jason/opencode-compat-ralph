# opencode-compat-ralph —— 需求与架构文档

| 项 | 内容 |
|---|---|
| 版本 | **v0.2（决策已定）** |
| 日期 | 2026-12-09 |
| 状态 | 决策全部落定，**待启动 M1 正式开发** |
| 项目名 | `opencode-compat-ralph` |
| 家族名 | `opencode-compat` |
| 命令名 | `/ralph` |
| 目标运行时 | OpenCode 2.4.5（CLI / TUI / OpenCode Rune 桌面端共用同一 server） |
| 来源 | 重构自 `anthropics/claude-plugins-official/plugins/ralph-loop`（MIT） |

---

## 1. 项目标识

| 项 | 值 |
|---|---|
| GitHub 仓库 | `opencode-compat-ralph` |
| npm 包 | `opencode-compat-ralph`（无 scope） |
| 用户命令 | `/ralph`（另保留 `RALPH max=N` 消息前缀供 CI 用） |
| 中文称号 | OpenCode 的 Claude 兼容层 · Ralph 循环 |
| 英文副标题 | Claude Code ralph-loop semantics, replayed on OpenCode. Unofficial. |

**README 定位声明（前三行必须出现，防止被误认作同类项目）：**

> Not a plugin bridge for OpenCode forks. Not a format converter. This re-plays Claude Code plugin hook semantics on OpenCode's native event model, one plugin at a time.
>
> Unofficial. Not affiliated with Anthropic or the OpenCode team.

---

## 2. 背景与问题

`ralph-loop` 是 Anthropic 官方的 Claude Code 插件，实现 Geoffrey Huntley 的 "Ralph Wiggum" 技术：把**同一个 prompt** 反复喂给 agent，让它靠工作区里已落盘的成果自我迭代，直到命中完成标记或达到迭代上限。

它的引擎是一个 **`Stop` hook**：会话要退出时，hook 脚本被调用，返回 `{"decision":"block","reason":<原 prompt>}` 阻止退出并把 prompt 回灌。

**OpenCode 没有等价机制**，因此该插件无法直接使用，原因逐条如下：

| 依赖项 | OpenCode 现状 |
|---|---|
| `.claude-plugin/plugin.json` + `hooks/hooks.json` 声明式 hook | 无此机制，扩展只能是 TS 插件模块 |
| `Stop` 事件（拦截退出） | 无"拦截退出"语义，只能事后观察回合结束 |
| stdin JSON（`session_id`/`transcript_path`）+ `decision:block` | 进程内回调，无此协议，也没有 JSONL transcript |
| `$CLAUDE_PLUGIN_ROOT` | 不存在 |
| 状态文件 `.claude/ralph-loop.local.md` + `sed`/`awk` 解析 YAML | 路径不适用，且解析方式脆弱 |
| markdown 命令 + `$ARGUMENTS` | ✅ 这一层兼容 |

结论：**只能重构，不能翻译。** 重构后可靠性高于原版（状态解析、完成判定、并发防护都可做得更严）。

---

## 3. 可行性结论（已实测，非推断）

在目标机（opencode v2.4.5）上用真实模型调用跑过 6 次，结论如下。

| # | 验证项 | 结果 | 证据 |
|---|---|---|---|
| V1 | V2 插件入口可用 | ✅ | 纯对象 `{ id, setup }` 可加载，无需 import 任何包 |
| V2 | V1 入口是否仍生效 | ❌ 不生效 | 双形态探针只打出 `V2 setup(ctx)`，`server()` 从未被调用 |
| V3 | 回合结束信号 | ✅ | `session.execution.succeeded`，sessionID 在 `ev.data.sessionID` |
| V4 | 读取会话消息 | ✅ | `ctx.session.context({ sessionID })` → 消息数组 |
| V5 | 续跑 | ✅ | `max=3`：日志 `ITER 2/3 → ITER 3/3 → MAX`，目标文件被追加 3 次 |
| V6 | 提前完成 | ✅ | promise 命中：`DONE at iteration 1`，未产生多余轮次 |
| V7 | 上限兜底 | ✅ | `MAX reached (5)` |
| V8 | 全局安装生效 | ✅ | 干净目录下无本地插件仍触发 `setup start → START → DONE` |
| V9 | 用户插话暂停 | ⚠️ 未实测 | 逻辑已实现，需人在 TUI 中途发言才能触发 |
| V10 | 斜杠命令注册 | ⚠️ 未实测 | `ctx.command.transform` 存在，`execute` 参数形态未验证 |
| V11 | 用量/token 预算 | ⚠️ 未实测 | 见过 `session.usage.updated` 事件，payload 未解析 |
| V12 | 执行失败事件 | ⚠️ 未观测 | 未产生失败样本，是否存在 `session.execution.failed` 待确认 |

**四个"文档上没有、只有实跑才知道"的事实**（本项目最有价值的部分）：

1. **v2.4.5 没有 `session.idle`**。官方插件文档示例仍写 `event.type === "session.idle"`，实际是 `session.execution.started` / `succeeded`，另有 `session.step.*`、`session.text.delta`、`session.inbox.enqueued`。照文档写必挂。
2. **`ctx.session.context()` 是扁平入参** `{ sessionID }`，不是 V1 client 的 `{ path: { id } }`；传错报 `SchemaError(Missing key at ["sessionID"])`。
3. **assistant 正文在 `content[]`，且 `reasoning` 与 `text` 混排**。首版测 promise 时跑满 5 轮，因为模型的思考文本里就带着 `RALPH_DONE`——不筛 `type === "text"` 必然误判提前完成。
4. **`session.synthetic()` 发的消息不进入 `context` 的 user 列表**。所以"用户插话"不能用文本比对，只能比对 **message id**。

---

## 4. 目标与非目标

### 目标（P0）

- G1 在同一会话内把同一任务反复回灌，上下文累积（复刻原版核心体验）
- G2 完成判定：命中 promise 即停，且不可因思考文本/正文顺口提及而误停
- G3 迭代上限必填，杜绝无限循环
- G4 用户插话即让位（不抢跑、不覆盖人的输入）
- G5 全程可观测：每步一行日志，可复原轨迹

### 目标（P1）

- G6 `/ralph` 斜杠命令入口（与消息前缀并存）
- G7 双层完成判据：promise（模型自报）+ 可选验证命令（退出码 0 才认）
- G8 预算三维：轮数 + 累计 token + 墙钟上限，任一触顶即停
- G9 `/ralph-cancel` 与状态清理

### 非目标

- N1 **不做** Claude 插件通用格式转换器（已有 acplugin / oh-my-opencode 占位，且 hook 语义不可直译）
- N2 **不支持** `PreToolUse`/`PostToolUse`/`PreCompact` 等其它 hook 事件（留给 `opencode-compat-hooks`）
- N3 **不接管** `.claude/` 目录、不改动用户既有配置
- N4 **不做** GUI 面板（Rune 的 GUI 扩展属另一套 `./gui-experimental` 接口）
- N5 不追求"阻止退出"的语义等价——只做"回合结束后立即续跑"

---

## 5. 使用场景

**适用**：成功判据可机检的任务（测试变绿、lint 干净、构建通过）；可无人值守的绿地开发；需要反复试错的改造。

**不适用**：需要人类判断的设计决策；一次性操作；判据模糊的"优化一下"；生产环境在线调试。

---

## 6. 架构设计

```mermaid
flowchart TB
  U["用户入口<br/>/ralph 命令 或 RALPH max=N 前缀"] --> E["入口解析<br/>max 必填 / promise / 验证命令"]
  E --> S[("ctx.storage<br/>ralph:sessionID")]
  S --> G["守卫<br/>重入 / 插话 / max / token / 墙钟"]
  EV["事件流<br/>session.execution.succeeded"] --> G
  G -->|"继续"| J["判定<br/>只取 content[type=text]<br/>promise 独占末行<br/>可选验证命令退出码"]
  J -->|"命中"| F1["FINISHED(done)"]
  J -->|"插话"| F2["PAUSED"]
  J -->|"超限/超预算"| F3["FINISHED(max/budget)"]
  J -->|"未完成"| SEND["发送下一轮<br/>session.synthetic"]
  SEND --> S
```

| 组件 | 职责 | 输入 | 输出 | 失败处理 |
|---|---|---|---|---|
| 入口 entry | 解析命令参数 / 控制行 | 用户消息文本 | State | 参数非法 → 回复用法，不启动 |
| 守卫 guard | 重入去重、插话检测、上限与预算判定 | 事件 + State + 消息列表 | 继续/停止决策 | 读状态失败 → 停止并记日志 |
| 判定 judge | promise 命中 / 可选验证命令 | 最后一条 assistant 的 text | done / continue | 读取异常 → 本步跳过，不误判完成 |
| 发送 sender | 续跑一轮 | 任务 + 轮次提示 | 新消息 | `synthetic` 失败回落 `prompt`，再失败则停 |
| 存储 store | 按 session 持久化状态 | State | 持久化 | JSON 损坏 → 丢弃状态并记日志 |

### 状态机

```
IDLE ──(识别 /ralph 或 RALPH 控制行)──▶ RUNNING(iteration=1)
RUNNING ──(promise 命中 或 验证命令退出 0)──▶ FINISHED(done)
RUNNING ──(出现新的 user message id)──▶ PAUSED
RUNNING ──(iteration >= max)──▶ FINISHED(max)
RUNNING ──(token 或 墙钟超预算)──▶ FINISHED(budget)
RUNNING ──(未完成)──▶ RUNNING(iteration++)
PAUSED/FINISHED ──(/ralph-cancel 或插话)──▶ IDLE
```

### 状态结构

```ts
type State = {
  active: boolean      // 是否在循环中
  iteration: number    // 当前轮次
  max: number          // 轮数上限，必填 ≥1
  promise: string      // 完成标记文本，默认 RALPH_DONE
  verify?: string      // 可选：验证命令，退出码 0 才认完成
  task: string         // 不含控制行的任务正文
  startedAt: number    // 墙钟预算起点
  budgetMs: number     // 墙钟上限
  tokensSoFar: number  // 累计用量
  tokenBudget: number  // 用量上限（0 = 不限）
  lastSent: string     // 最后一次发送内容（排查用）
  lastUserID: string   // 真人最后一条 user 消息 id（插话锚点）
}
```

---

## 7. 关键设计决策（ADR）

| # | 决策 | 备选方案 | 取舍理由 |
|---|---|---|---|
| D1 | 触发用 `session.execution.succeeded` | `session.idle` | 实测后者在 v2.4.5 不存在 |
| D2 | 完成判定只取 `content[type=text]`，且 promise 独占末 3 行之一 | 全文本正则匹配 | 实测证明 reasoning 会污染判定 |
| D3 | 插话检测比对 message id | 文本比对 | synthetic 消息不进 user 列表，文本比对 100% 误判（已实测） |
| D4 | 状态存 `ctx.storage` | 状态文件（原版做法） | 免去 YAML 手写解析、原子性由宿主保证、按 session 隔离 |
| D5 | `max` 必填 | 默认无限（原版行为） | 原版默认 0 等于无限，是事故级默认值 |
| D6 | 宿主交互收敛到 `host.ts` 单点 | 直接散落在各处 | 上游改 API 时只改一个文件，配 5 条冒烟断言 |

---

## 8. 与原版的差异

| 维度 | 原版 ralph-loop | 本方案 |
|---|---|---|
| 文件数 | 5（含 7.5KB bash + 7KB setup 脚本 + hooks.json + 2 md） | 1 个 TS 文件（后续拆 `host.ts`） |
| 触发 | Stop hook 拦截退出 | 回合结束后补发（多一次往返） |
| 状态 | `.claude/ralph-loop.local.md` + `sed`/`awk` | `ctx.storage` |
| 消息读取 | transcript JSONL + perl 正则 | `ctx.session.context()` |
| 完成判据 | `<promise>X</promise>` 精确串 | promise 独占末行 + 可选验证命令（更严） |
| 迭代上限 | 默认 0（无限） | 必填 |
| 预算 | 无 | 轮数 + token + 墙钟 |
| 插话处理 | 无 | 让位并暂停 |
| 中止 | `/cancel-ralph` 删状态 | 插话即停 + `/ralph-cancel` |

---

## 9. 风险登记

| # | 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|---|
| R1 | 上游 API 漂移（事件名/入参形态再变） | 高 | 高 | `host.ts` 适配层 + 每次升级跑 5 条冒烟断言 |
| R2 | promise 误判导致提前停止 | 中 | 高 | 只取 text + 独占末行；验证命令作为第二判据 |
| R3 | 长循环烧钱 | 中 | 高 | max 必填 + token 预算 + 墙钟上限 |
| R4 | 插话误判导致循环停不下来 | 低 | 中 | id 比对（已实测依据）；PAUSED 立即写 `active:false` |
| R5 | 全局插件影响所有项目 | 中 | 中 | 正式版默认项目级安装；全局仅留显式前缀开关 |
| R6 | 模型谎报完成以图退出 | 中 | 中 | 判据不放宽；验证命令兜底；完成即要求写报告 |
| R7 | 一次性的 spike 与正式版并存造成混乱 | 中 | 低 | M1 用同名文件覆盖 `~/.config/opencode/plugins/ralph.ts` |
| R8 | 与既有 `opencode-plugin-compat` / `opencode-compat-shim` 混淆 | 中 | 中 | README 定位声明 + 仓库描述固定模板 |

---

## 10. 交付计划

| 里程碑 | 内容 | 验收标准 |
|---|---|---|
| **M0（已完成）** | spike 单文件跑通等价性 | V5/V6/V7/V8 四项实测通过 |
| M1 | 正式重构：入口（`/ralph` 命令 + 前缀）、守卫、判定、三维预算、`host.ts` 拆分、日志分级 | 6 个回归 fixture 全绿；插话分支实测有日志；同轮重入=0 |
| M2 | 评测集 ≥10 条：正常完成 / 不可完成任务 / 模型谎报 / 超长任务 / 中途插话 / 状态损坏 / 验证命令失败 | 判据正确率 100%，无失控循环 |
| M3 | 开源发布：仓库、npm、导航仓、README 定位声明 | 安装即用；README 首段含定位声明；MIT |

---

## 11. 决策记录（本版全部落定）

| # | 决策项 | 结论 | 对开发的影响 |
|---|---|---|---|
| A1 | 入口形态 | **两者都给**：`/ralph` 命令 + `RALPH max=N` 前缀 | M1 增加命令注册；前缀保留给 CI/脚本 |
| A2 | 完成判据 | **双层**：promise 自报 + 可选验证命令 | M1 增加 `verify` 字段与退出码判定 |
| A3 | 预算维度 | **三维**：轮数 + token + 墙钟 | M1 增加 `tokensSoFar`/`budgetMs` 与 usage 事件订阅 |
| A4 | 安装作用域 | 正式版**项目级**，全局仅留前缀开关 | README 默认给项目级安装命令 |
| A5 | 是否开源 | **是**，独立仓库，MIT | M3 执行；NOTICE 声明来源 |
| A6 | 现有 spike | 保留可用，M1 同名覆盖 | 无需回滚动作 |
| B1 | 项目名 | `opencode-compat-ralph` | 立即占名 |
| B2 | role 词 | `compat`（放弃 `shim`，后者偏贬义、传播弱） | 家族统一用 `compat` |
| B3 | 系列化 | **是** | 采用 `opencode-compat-<target>` 公式 |
| B4 | npm scope | **不带 scope** | 安装字符串最短 |
| B5 | 导航仓 | **现在就建**，README 分「Available / Planned」两列 | 占名，且不显空 |

---

## 12. 命名与家族规划

### 12.1 命名公式

```
opencode-compat-<target>
```

| 位 | 取值 | 理由 |
|---|---|---|
| `opencode` | 固定 | 生态搜索命中（社区插件普遍以 opencode- 开头） |
| `compat` | 固定 | 开发者主动搜索词，非自造词；语义零歧义 |
| `<target>` | 被适配对象原名 | `ralph` / `hooks` / `skills` / `commands` / `mcp` |

命令名不走此公式，单独命名且越短越好：`/ralph`、`/cc-hooks`。

### 12.2 家族路线图

| 层 | 名字 | 职责 | npm 现状 |
|---|---|---|---|
| 导航（品牌） | `opencode-compat` | 只放 README + roadmap，不装代码 | ✅ 空闲 |
| 项目 1 | `opencode-compat-ralph` | Stop hook 语义 → `execution.succeeded` | ✅ 空闲 |
| 项目 2 | `opencode-compat-hooks` | `PreToolUse`/`PostToolUse` 通用桥 | ✅ 空闲 |
| 项目 3 | `opencode-compat-skills` | `SKILL.md` → `.opencode/skills` | ✅ 空闲 |
| 项目 4 | `opencode-compat-commands` | 命令 + `$ARGUMENTS` | ✅ 空闲 |
| 项目 5 | `opencode-compat-agents` | subagent 定义迁移 | ✅ 空闲 |
| 项目 6 | `opencode-compat-mcp` | `.mcp.json` → `opencode.json` | ✅ 空闲 |

**发布策略**：独立仓，不做 monorepo。先发项目 1，拿到 star 再开下一个。

### 12.3 搜索意图覆盖

| 用户真实搜索 | 命中方式 |
|---|---|
| `opencode ralph` | 包名含 ralph |
| `opencode claude compat` | 包名含 compat |
| `claude plugin opencode` | 仓库描述写 "Claude Code ... on OpenCode" |
| `ralph loop 无限循环 ai` | README 中文段落 + 命令名 `/ralph` |
| `claude code stop hook opencode` | README 的技术对照章节（本项目独有内容） |

### 12.4 命名禁区

1. **不用 `claude` / `anthropic` 作品牌前缀**（Anthropic 商标；仅可作描述性提及，且必须标注 Unofficial）
2. 不加 `-official` / `-pro` / `-plus`（误导性命名）
3. 不复用已占名：`opencode-ralph-loop`（npm 1.0.10）、`opencode-loop`（0.1.0）、`opencode-bridge`（3.1.5）
4. 不用 GitHub 上已同名且活跃（>30★）的名字：`opencode-compat-shim`（30★）、`opencode-plugin-compat`（12★）

### 12.5 已知撞名与处理

| 既有仓库 | ★ | 它是什么 | 处理 |
|---|---|---|---|
| `Hona/opencode-ralph` | 130 | OpenCode SDK + OpenTUI 实现 | 不复用该名；README 不提对方以免引战，只讲自己的对照实验 |
| `rot13maxi/opencode-ralph` | 46 | Ralph 插件 | 同上 |
| `charfeng1/opencode-ralph-loop` | 111 | npm 同名包已占 | 同上 |
| `oakimov/opencode-plugin-compat` | 12 | 给 OpenCode **fork** 用的插件兼容桥 | README 定位声明直接撇清 |
| `ArcticWinterSturm/opencode-compat-shim` | 30 | Hermes Agent 免费档修复 | 名字最近，需一句撇清 |
| `ajaynomics/opencode-compat` | 0 | 版本化兼容矩阵 | 同名但 0★，不构成阻碍；导航仓简介需区分 |

---

## 13. 待确认清单（M1 前需 3 次探针）

1. `PAUSED`（插话）分支未实测。
2. `ctx.command.transform` 的 `execute` 参数形态未验证。
3. `session.usage.updated` 的 payload 结构未解析（token 预算依赖）。
4. `session.execution.failed` 是否存在未确认（失败路径依赖）。
5. `ctx.storage` 是否随会话删除自动清理未确认（残留状态处理）。

---

## 附录 A：实测 API 清单（v2.4.5）

| 项 | 形态 |
|---|---|
| 插件入口 | `export default { id, async setup(ctx) { ... return cleanup } }`（无需 import） |
| 事件 | `ctx.event.subscribe({ signal })` → `{ id, created, type, durable:{aggregateID}, location, data }` |
| 回合结束 | `session.execution.succeeded`，`ev.data.sessionID` |
| 读消息 | `ctx.session.context({ sessionID })` → `[{ id, time, type:'user'\|'assistant', text?, content? }]` |
| assistant 正文 | `content: [{ type:'reasoning'\|'text', text }]`，只取 `type==='text'` |
| 发消息 | `ctx.session.synthetic({ sessionID, text, delivery:'queue' })`，回落 `ctx.session.prompt(...)` |
| 状态 | `ctx.storage.get(key)` / `set(key, value)` / `remove` / `scan` |
| 工具钩子 | `ctx.tool.hook("execute.before", e => ...)`，`e = { tool, sessionID, agent, messageID, id, input }` |
| 命令 | `ctx.command.transform(editor => editor.add({ name, description, execute }))`（execute 未实测） |
| V1 入口 | `server()` 在 v2.4.5 **不被调用** |

---

## 附录 B：命名占用检查（2026-12-09 实测）

**npm 空闲**：`opencode-compat`、`opencode-compat-ralph`、`opencode-compat-hooks`、`opencode-compat-skills`、`opencode-compat-commands`、`opencode-compat-agents`、`opencode-compat-mcp`、`opencode-ralph`、`ralph-opencode`、`opencode-shim`、`opencode-shim-ralph`

**npm 已占**：`opencode-ralph-loop`（1.0.10）、`opencode-loop`（0.1.0）、`opencode-bridge`（3.1.5）

**GitHub 同名已占**：`opencode-ralph`（两个：130★ / 46★）、`opencode-compat`（0★）、`opencode-compat-shim`（30★）、`opencode-plugin-compat`（12★）

**结论**：`opencode-compat-ralph` 在 npm 与 GitHub 两侧均干净，为本项目定名。
