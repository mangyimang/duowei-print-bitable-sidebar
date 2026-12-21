# 需求文档：气泡提示语优化同步至 duowei-print-bitable-sidebar

- 版本：v1（已实施）
- 日期：2026-11-18
- 源项目：`D:/项目/打印宝/duowei-print-bitable-main/duowei-print-bitable-main`（`需求-气泡提示语优化.md`，已实施）
- 目标项目：`D:/项目/打印宝/duowei-print-bitable-sidebar`
- 约束：**只同步提示链路**（文案来源、语气、图标、停留时长、上屏清洗）；渲染、打印、存储、批量事务、权限判断逻辑零改动

---

## 1. 本次同步的是什么

主仓的「气泡提示语优化」不是改几句文案，而是把散落的提示收敛成一条可测的链路：

| 能力 | 落点 | 解决的问题 |
| --- | --- | --- |
| 文案单一来源 | `src/core/feedback-copy.ts` | 同一句话在多处手写，改一处漏一处 |
| 语气（tone） | 每条 code 自带 `progress/info/success/warning/error` | 只读提示被染成红色告警、成功也弹红叹号 |
| 主行 + 次行 | `src/components/status-feedback.ts` `composeStatusLine` | 一条气泡里塞五个 span，用户不知道先看哪句 |
| 停留时长 | `durationFor` | 长文案 2.6s 读不完；错误和成功一样快消失 |
| 防覆盖 | `createFeedbackGate` | 错误刚上屏就被下一条进度顶掉 |
| 上屏清洗 | `sanitizeForUser` / `describeError` | `[object Event]`、`traceId`、`HTTP_500`、`15000ms` 直接弹给用户 |

## 2. 改动清单

### 2.1 新增文件（与主仓字节一致）

- `src/core/feedback-copy.ts`（101 条 code + 长度常量 + 清洗函数）
- `src/components/status-feedback.ts`（tone 优先级 / 时长 / 合行 / 防覆盖）
- `tests/feedback-copy.test.ts`（17 项：禁止词、长度、命名、清洗、时长、合行、防覆盖）

### 2.2 对齐的纯逻辑文件

| 文件 | 变化 |
| --- | --- |
| `src/components/batch-read-feedback.ts` | 返回 `status/tone/error/retryAvailable`；超时主行自洽，次行不再重复技术细节 |
| `src/components/batch-workspace-action-state.ts` | `outputBlockReason` 改按真实原因归因（只读 → `hint.permission.readonly`，忙 → `hint.busy`，其余留空） |
| `src/core/workspace.ts` | `contextDecisionCancelStatus` → `contextDecisionCancelStatusCode`（返回 code，不再拼中文）；保留本仓独有的 `records` 请求类型 |
| `src/host/read-timeout.ts` | 超时文案去 `operation` 与 `ms`，`operation` 降级为诊断字段 |

### 2.3 `src/App.vue`

- 新增 `showStatus(text, tone)` / `showCopy(code, params)` 作为状态条唯一写入口；`status.value =` 直接赋值从 46 处降到 0。
- `statusTone` 与 `status` 成对写入；`watch(status)` 用 `durationFor(tone, text)` 决定停留时长，收起即释放 gate。
- 状态条从「五个 span 同框」改为「主行结论 + 次行原因」，图标按 tone 分 5 态（error/warning/info/progress/success）；`role="alert"` 只在真错误时使用。
- 只读权限提示改为信息态（`status.permission.readonly`），不再复用红色感叹号。
- 弹窗三场景拆标题：返回预览 / 重新加载 / 切换记录；模板管理与空态文案改为从 code 取。
- PDF 气泡去掉「纸张 210×297 pt」这类工程信息。
- `只读回退` → `只读副本`。

### 2.4 测试迁移

`batch-workspace-action-state` / `workspace` / `bitable-gateway` / `feishu-context` 的中文字面量断言改为「断言 code」或「断言错误类型 + `operation` 属性」，避免文案改动就红。

## 3. 与主仓的刻意差异（不是漏做）

| 差异 | 原因 |
| --- | --- |
| 加载成功不弹「模板已加载，数据已绑定」 | 本仓每次切记录都会重载，加这条等于每次操作弹一次成功提示 |
| 模板目录增删改不弹成功提示 | 列表变化就地可见，本仓 v1 已定为静默 |
| 手动刷新预览不弹成功提示 | 画布已变，结果可见 |
| 「先点击「选择记录」，勾选要打印的记录」「图片加载失败，对应位置留空」用 `showStatus(text, tone)` 而非入表 | 场景只存在于本仓，不往共享字典塞单仓专用 code |

## 4. 验收

- `npm run check`（vue-tsc）通过。
- `npm test`：316 项 / 315 通过。唯一失败 `tests/designer-components.test.ts`（侧边栏组件清单断言）为**既有问题**，与本次改动无关。
- 生产构建通过；产物内旧文案 `只读回退`、`没有编辑权限，无法修改模板或打印`、`按空白输出`、`纸张尺寸多种`、`模板有未保存修改` 均为 0 次；新文案（`阅读权限下不能打印`、`模板没有保存，原来的模板仍可用`、`只读副本`）在位。

## 5. 未做的事

- 未动渲染 / 打印 / 存储 / 批量事务 / 权限判断。
- 未改按钮 label、菜单项、`aria-label`。
- 未处理 `docs/GOAL-气泡提示语优化-v2.md` 里仍待确认的 D1–D5（该文件是另一轮更细的文案取舍，与本轮同步不冲突）。
