# dsh-prompt-manager

DeepSeek Harness（DSH）的系统提示词管理插件：捕获每次装配进模型的系统提示词，追溯每一段的来源，再用按目标生效的规则管理注入。

- 适用：DSH web profile（0.2.x），Cordis 服务式插件
- 版本：1.1.1
- 许可证：MIT
- 仓库：<https://github.com/errrror404125/dsh-prompt-manager>

## 功能

- **捕获注入文本**：每次系统提示词装配（@deepseek-ai/dsh-system-prompt 的 assemble）后，抓取输出段落全文、字节数、状态（保留 / 新增 / 替换 / 丢弃）、目标（provider / model / agentKind / preset / role / workspace / session / depth）与生效策略 revision；写入 `$DSH_HOME/prompt-manager/capture.json`（同一目标只保留最新一次，最多 8 个目标），并在内存中保存最近 8 条。
- **追溯注入来源**：在 SystemPrompt 原型上拦截 `section / context / variable` 注册，用调用栈定位包名与文件行号；加载前已注册的段落回退到已启用插件包的静态扫描；仍无法识别时使用少量强前缀启发式（`pm:`、`dsh-purge*`、`deployment:persona*` 等）。
- **管理来源**：`sources` 规则按段落名 glob 做 `drop / keep / replace`（可带 `when / except` 条件，支持 `provider / model / agentKind / preset / role / workspace / session / depth` 的 glob、数组与 `{glob|exact|prefix}` 对象）；`rewriters` 对其他插件的改写器（如 dsh-purge）做 `keep / cancel`，`cancel` 恢复改写前的原始段落；`blocks` 是插件自有注入块（段名 `pm:<id>`），可按 `order` 与 `before / after` 锚点插入，支持变量插值与条件；顶层 `enabled` 一键停用全部规则。
- **设置页 UI**：设置 → 提示词管理（`settings.section` id `prompt-manager`，order 13），含捕获 / 来源 / 注入块 / 改写器 / 配置五个页签，支持搜索、按状态与来源筛选、展开全文、复制、从捕获的一键新建丢弃规则、表单保存热生效、原始 YAML 编辑，全部用 DSH 主题 token，带克制动效与 `prefers-reduced-motion` 回退。
- **Web API**：`GET /api/prompt-manager` 返回状态、策略、捕获、来源归属与规则摘要；`POST` 支持 `reload / saveConfig / saveYaml`。
- **命令**：`/prompt-manager status | capture | inspect <section> | rules | last | reload`。

## 工作流：捕获 → 溯源 → 管理

1. **捕获**：模型每次装配系统提示词，插件（挂在瀑布最后、dsh-purge guard 外层）先让全部改写器跑完，再用策略作用于最终段落，并调用 `buildCapture` 生成捕获记录；`capture.json` 约 700ms 防抖落盘。
2. **溯源**：`lib/provenance.js` 在 `SystemPrompt` 原型上包一层注册钩子（不改 Cordis 上下文绑定），记录「段名 → 插件包 / 文件 / 行号」；页面打开时对缺失段名扫描 profile 依赖包、`D:\DSH\plugins\*` 与核心 `@deepseek-ai/dsh-*` 服务端包的 `lib` 目录（字面量匹配 + 行号），结果在进程内缓存。
3. **管理**：在「捕获」页找到要处理的段落，点开后有「复制全文」「丢弃此段」（非本插件段落）、「查看规则」或「编辑注入块」。丢弃会切到「来源」页并生成一条草稿规则；修改完点底部「保存更改」，服务端先做 `normalizeConfig` 校验，再原子写入 `config.yaml`、重读并返回最新状态，后续装配立即使用新规则；配置错误时保留上一次有效配置并在页面顶部显示原因。

## 安装

### 本地开发安装（本机约定）

源码在 `D:\DSH\workspace2\build\dsh-prompt-manager`，可用 `install.mjs` 同步到 `D:\DSH\plugins\dsh-prompt-manager`：

    node install.mjs              # 先做 DSH 家目录快照，再复制插件、建 Junction、写 profile patch
    node install.mjs --dry-run    # 只看会做什么
    node install.mjs --skip-snapshot

安装脚本会：复制插件文件；在 `profiles/web/node_modules/dsh-prompt-manager` 建 Junction（已存在则保留）；`$DSH_HOME/prompt-manager/config.yaml` 不存在时从 config.example.yaml 复制；在 `profiles/web/cordis.patch.yml` 末尾用 `- insert:` 追加一行（已存在则跳过）。之后对核心做一次热重启即可加载服务端新代码。

### 作为 DSH 包发布

package.json 已声明 `dsh.bundle.patch = ./cordis.patch.yml`（bundle 层通过 `- insert:` 挂载 `dsh-prompt-manager` 行）与 `dsh.client`（`platform: web`，`exports["./client"]` 指向手写客户端 bundle `lib/client.js`）。打包：

    npm pack

产物形如 `dsh-prompt-manager-1.1.1.tgz`（当前打包件在 `D:\DSH\plugins\dist\dsh-prompt-manager-1.1.1.tgz`）。安装到其他 DSH：把 tgz 解包到对应 profile 的 node_modules，或用 DSH 的插件/市场机制安装后重启。

## 设置页 UI

入口：DSH → 设置（Ctrl+,）→ 左侧「提示词管理」。

- **捕获**：目标下拉（provider · model · agentKind · preset · 时间）、统计卡（输出段落 / 注入字节 / 保留 / 新增与替换 / 丢弃）、搜索、状态筛选、来源分组 chips；点击段落卡片展开全文与来源信息（包名、置信度、文件:行号、命中规则）。页面每 8 秒静默刷新状态，当同目标的新捕获到达时保留展开/筛选状态。
- **来源 / 注入块 / 改写器**：规则卡片表单。条件编辑器采用「启用开关 + 维度下拉 + 值多选」：每条条件先开关，再选维度（模型商 provider / 模型 model / 代理类型 agentKind / 预设 preset / 角色 role / 工作区 workspace / 会话 session / 深度 depth），点「选择值」展开复选列表勾选或取消；候选值自动汇总自历史捕获目标、现有规则条件和服务端返回的 agent preset 列表，也可在面板底部输入自定义值（支持 `*` 通配，如 `deepseek*`）。同一条件里多选值为「或」关系，多个启用的条件同时满足才命中（与）；`when` 是命中条件，`except` 中启用的条件全部满足时排除（同一条件多选仍为或）。关掉某条的启用开关会保留其已选值但不参与匹配。`depth` 纯数字会保存为数字；复杂对象 `{exact|prefix|glob}` 仍兼容显示为可移除的值标签。
- **配置**：全局 `enabled` 开关、配置文件 / 追踪 / 捕获路径与最近装配信息、原始 YAML 编辑器（保存时校验并热重载；保存 YAML 会覆盖其他页签未保存的表单草稿）、从磁盘重新加载。
- **保存条**：有未保存表单或 YAML 时底部出现吸底保存条，可「放弃」或「保存更改」；保存成功按钮短暂显示对勾并弹出 toast；保存失败在顶部红色横幅显示服务端错误。
- **文件型块 / 替换文本**：来自 `file` 的注入块显示文件解析后的当前文本与提示，直接编辑文本框会把该项转为内联 `inline`；未编辑则保存时保留 `file` 字段。
- 页签滑块、卡片入场 stagger、展开区 grid-rows 动画、复制按钮对勾描边、开关弹簧与保存成功态使用统一曲线 `cubic-bezier(.3,1.45,.5,1)` / `cubic-bezier(.16,1,.3,1)`；`prefers-reduced-motion` 下动效关闭。

## 配置

配置文件默认 `$DSH_HOME/prompt-manager/config.yaml`，修改后约 1 秒热加载（也可 `/prompt-manager reload` 或页面保存）。示例：

```yaml
version: 1
enabled: true
description: 可选说明

blocks:
  - id: yuyu-persona
    file: persona-yuyu.md          # 或 inline: "文本"
    order: 9500                    # 默认 9500，段名 pm:yuyu-persona
    position: { after: dsh-default-prompt:base }  # 或 before；与 order 排序互斥使用
    interpolate: true
    when:
      agentKind: main
    except:
      preset: mcp-*
    description: 主代理人设

sources:
  - id: persona-main-only
    match: ['deployment:persona*', 'persona', 'persona-*']   # 字符串或数组，glob
    action: drop                   # drop | keep | replace
    when: { agentKind: subagent }
  - id: purge-deepseek-keep
    match: ['dsh-purge*', 'dshpg-*']
    action: keep
    when: { provider: 'deepseek*' }

rewriters:
  - id: dsh-purge                  # 对应 guard 的 id
    sections: ['dsh-purge*', 'dshpg-*']
    action: cancel                 # keep | cancel
    when: { provider: 'qwen*' }
```

- 规则按声明顺序执行；`sources` 先命中先生效（首条规则决定该段动作），`rewriters` 以 `(id, 条件)` 匹配。
- 同一字段给出多个值（数组）时任一值命中即可；不同字段之间是且关系。`when` 中启用的条件全部满足才命中，`except` 中启用的条件全部满足才排除；值支持字符串 glob、数字、数组、`{glob|exact|prefix}` 对象；`workspace` 比较时统一斜杠并忽略大小写。空条件对象 `{}` 视为未设置。
- 条件字段：`provider`、`model`、`agentKind`（`main` / `subagent`）、`preset`、`role`、`workspace`、`session`、`depth`。
- `replace` 需要 `inline` 或 `file`（两者互斥）；`inline` 可为空字符串。

## 数据文件与路径

- 配置：`$DSH_HOME/prompt-manager/config.yaml`（可用插件行 `config.configPath` 覆盖）
- 追踪：`$DSH_HOME/prompt-manager/trace.json`（最近一次装配的摘要、目标与规则计数；`config.trace: false` 可关闭）
- 捕获：`$DSH_HOME/prompt-manager/capture.json`（最多 8 个目标的最新捕获全文；`config.capture: false` 可关闭）
- 设置页样式节点：`document#dsh-prompt-manager-style`

## HTTP API

`/api/prompt-manager`（挂在 DSH connection 的 fetch 路由上，同源、带浏览器会话认证）。

- `GET`：返回 `{ ok, at, plugin, status, paths, raw, rawText, rawError, policy, captures, provenance, registrations }`；`captures[].entries[]` 每项含 `name / text / bytes / state / source / rule`；`hints` 含已注册的 `presets` 与由 `role-*` 预设推导出的 `roles`。
- `POST`（`content-type: application/json`）：
  - `{ "action": "reload" }`：从磁盘重读配置。
  - `{ "action": "saveConfig", "raw": { ... } }`：校验并写入 `raw`（YAML），返回最新状态。
  - `{ "action": "saveYaml", "yaml": "..." }`：解析 YAML 文本、校验并写入。
  - 失败返回 `{ ok:false, error }` 且 HTTP 400（校验/重载）或 415（非 JSON）。
- 每次成功变更返回完整最新状态，页面无需再拉一次。

## 命令

- `/prompt-manager status`：启用状态、规则计数、捕获数、配置文件与最近装配摘要。
- `/prompt-manager capture`：最近一次捕获的段落清单（`+` 新增、`~` 替换、`-` 丢弃、空格保留）。
- `/prompt-manager inspect <section>`：该段在最近捕获中的状态、字节数、来源归属与全文。
- `/prompt-manager rules`：blocks / sources / rewriters 当前规则。
- `/prompt-manager last`：最近一次 trace JSON。
- `/prompt-manager reload`：重载配置。

## 开发与测试

    cd D:\DSH\workspace2\build\dsh-prompt-manager
    node --test test/*.test.mjs
    node --check lib/client.js

测试覆盖：规则匹配与策略（`match / policy`）、配置校验与 `saveRaw`、真实 Cordis + SystemPrompt 集成、purge guard 协作（`purge-coop`）、`CaptureStore / buildCapture`、`provenance` 栈解析与原型补丁、Web API（GET / saveConfig / saveYaml / 非法配置 400 / 非 JSON 415）。客户端 bundle 可在 jsdom 下用假 React 验证模块注册与设置槽位。

源码结构：

- `lib/index.js`：插件入口、装配包装、策略执行、捕获、命令、Web API 挂载
- `lib/config.js`：配置校验 / 热加载 / `saveRaw` / YAML 序列化
- `lib/match.js`：目标提取与条件 / glob 匹配
- `lib/policy.js`：blocks / sources / rewriters 应用算法
- `lib/capture.js`：捕获构建与去重存储
- `lib/provenance.js`：注册拦截、调用栈包解析、静态扫描与启发式
- `lib/api.js`：状态快照与 HTTP 路由
- `lib/client.js`：设置页客户端 bundle（手写 `window.__ModuleLoader__.load`，无构建步骤，使用 `React.createElement`）

## 兼容性与已知边界

- 依赖 `@deepseek-ai/dsh-system-prompt` 的 `systemPrompt.assemble` 与 `system-prompt/assemble` 瀑布；依赖 DSH web profile 的 `settings.section` / `settings.section.icon` 槽位与 `connection.fetch.register` 路由 API。
- `provenance` 的注册拦截只覆盖插件加载之后发生的注册；此前的段（如内置 harness / tools 段）由静态扫描与启发式归属，页面会用「扫描 / 推断 / 未识别」标注置信度，存在多包引用同一段名时命中优先级不保证唯一。
- 静态扫描是同步的、在进程内首次解析缺失段名时执行（profile 依赖包 + `D:\DSH\plugins` + 核心服务端插件，约 900 个 JS 文件、27MB 上限），结果缓存；不会扫描 `dsh-prompt-manager` 自身。
- 捕获的是最终序列化前的段落文本；大段全文（例如 40 万字节的 tools:sdk）会原样存入 `capture.json`，文件约 200KB。
- 设置页处于 DSH 的窄弹窗内，使用响应式栅格与单列状态信息；更小的宽度依赖 `@media (max-width: 760px)` 断点（按视口宽度，而不是容器宽度）。
- 捕获持久化为尽力而为：写失败不影响装配；表单保存失败会保留上次有效配置。

## License

MIT
