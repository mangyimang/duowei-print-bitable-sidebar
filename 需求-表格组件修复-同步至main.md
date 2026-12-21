# 需求文档：表格组件修复同步至 duowei-print-bitable-main

- 版本：v1（待确认，未改动任何目标项目文件）
- 日期：2026-11-16
- 状态：**待确认**
- 源项目：`D:/项目/打印宝/duowei-print-bitable-sidebar`
- 目标项目：`D:/项目/打印宝/duowei-print-bitable-main/duowei-print-bitable-main`
- 前置：`需求-右键菜单粘贴数据源-同步至main.md`（已执行完成）

---

## 1. 背景

本项目在表格组件上先后修过三处问题，本次要求把它们同步到目标项目，且不影响目标项目其他功能。

| 编号 | 问题 | 用户可见现象 | 修复手段 |
| --- | --- | --- | --- |
| T1 | 表格内容保存后丢失 | 编辑模板加表格 → 保存成功 → 勾选多条记录打印预览，表格内容为空 | 保存侧把无绑定的静态行转存为 `detailTemplateRows`（`data` 置空防业务数据泄漏）；输出期按记录注入运行时值；保存后用落库模板重绑画布 |
| T2 | 双击表格单元格报错 | 拖入表格 → 双击单元格 → webpack 运行时错误浮层 `_b.focus is not a function` | 构建期 loader 把单元格编辑框 ref 从数组解出再 `focus/select` |
| T3 | 右键粘贴数据源落到单元格失效 | 复制字段后右键单元格，「粘贴」置灰 | 构建期 loader 让宿主接管菜单 + 适配层进入内联编辑插入 token |

T2、T3 的 loader 补丁与用例已在上一轮同步中完成（`B-TABLE-EDIT-01/02` 已在目标项目通过）。本次实际缺口在 T1。

## 2. 现状核验（只读，未改动目标项目）

### 2.1 代码层：三处修复全部在位

| 修复落点 | 源项目位置 | 目标项目核验 | 结论 |
| --- | --- | --- | --- |
| 静态行转存通道 | `src/engine/designer-adapter.ts:199` `hasBoundTableVariable`、`:237-241` 静态行分支、`:164-165` 还原 | 与源项目 **0 行差异**（两文件同 62,466 B，`DETAIL_TEMPLATE_ROWS` 行号完全对应） | 在位 |
| 输出期按记录注入 | `src/core/data-sources.ts` `prepareTemplateForOutput` 静态模板行变量 | 0 行差异（同 16,162 B） | 在位 |
| 保存后画布重绑 | `src/App.vue` `canvasRebindFailed` / `ensureBatchLayout` / `captureTemplateBaseline(saved.template)` | 目标 `src/App.vue:1102-1125` 同构；核心注释「保存会把画布规范化（表格行转存为模板行、清掉运行时记录值）」逐字一致 | 在位 |
| 详情表能力 | `src/core/detail-tables.ts` | 0 行差异 | 在位 |
| 模板行持久化契约 | `src/core/template-repository.ts` `sanitizeTemplate` | 0 行差异 | 在位 |
| T2 单元格焦点 | `scripts/designer-table-loader.cjs:17-22` | 在位（`B-TABLE-EDIT-01` 已通过） | 在位 |
| T3 菜单粘贴 | `scripts/designer-table-loader.cjs:37-47` | 在位（`B-TABLE-EDIT-02` 已通过） | 在位 |

结论：**T1/T2/T3 的代码无需任何改动**，也不需要再碰 `App.vue`（两项目 App.vue 差异 675 行，整体覆盖会删掉 automation、host 等目标项目独有模块）。

### 2.2 缺口：回归用例与文档

| 缺口 | 源项目 | 目标项目 | 影响 |
| --- | --- | --- | --- |
| `B-STATIC-TABLE` 用例 | `tests/detail-tables.test.ts` 3 个（第 148 / 184 / 204 行） | **缺失**（目标文件 117 行，源项目 225 行） | T1 的持久化契约无测试保护，`sanitizeTemplate` 一旦回退清空 `detailTemplateRows`，目标项目零信号 |
| 辅助函数 | `scalarJob()` / `designerStub()` / `memoryRepository()` | 缺失（已确认无同名冲突） | 3 个用例的前置依赖 |
| 需求文档 | 本文件 | 无 | 表格丢失的根因、契约与验收口径无处可查 |

三个用例覆盖的契约：

1. `unbound table rows persist as template rows and survive a reload`：静态行落库为 `detailTemplateRows`、`data` 为空、重载后仍能还原为画布行、输出期按记录注入；
2. `a table bound to a data source variable still discards runtime rows`：绑定数据源变量的表格仍丢弃运行时行（防止把业务数据写进模板）；
3. `static template rows render per record without changing pagination`：静态模板行按记录输出且不改 `autoPaginate`。

### 2.3 明确不属于本次同步的差异

| 差异 | 规模 | 判断 |
| --- | --- | --- |
| `src/App.vue` | 675 行 | 项目定位差异（目标项目含 automation/host/记录视图入口），非待同步内容 |
| `components/batch-read-feedback.ts` 等 7 个文件 | 4-20 行 | 两项目各自演进，与表格无关 |
| 目标项目独有 `src/automation/*`、`host/automation-*` | 24 个文件 | 目标项目独有能力，禁止改动 |

### 2.4 一处可观察瑕疵（建议不动）

目标项目 `src/App.vue:1102` 缩进为 7 个空格：`       let canvasRebindFailed = false;`（源项目为 4 个空格）。属历史手工复制残留，语法与行为无影响，本次不改（若你要求格式化，单独说明）。

## 3. 需求条目（FR）

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| FR-1 | 把 3 个 `B-STATIC-TABLE` 用例与 3 个辅助函数追加到目标项目 `tests/detail-tables.test.ts`，断言口径与源项目逐字一致 | P0 |
| FR-2 | 把本文档同步到目标项目（位置见 D1） | P0 |
| FR-3 | 同步后校验：`npm test` 从 364 增至 **367**、通过数从 363 增至 **366**，失败仍只有既有的 `designer-components.test.ts:5` | P0 |
| FR-4 | 不修改目标项目任何源码（`App.vue`、`designer-adapter.ts`、`data-sources.ts`、`detail-tables.ts`、`template-repository.ts`、loader） | P0 |
| FR-5 | 不改动 `automation-*`、`host/*`、纸张尺寸、记录视图等其他模块；不引入新依赖 | P0 |

## 4. 边界（不做）

- 不做 T1 之外的表格能力扩展（合并单元格、分页配置等）。
- 不修目标项目既有的 `designer-components.test.ts:5` 红项。
- 不清理目标项目根目录的 `- 副本` 临时文件。
- 不提交 git（除非 D3 另行要求）。
- 不做 `App.vue` 格式化/缩进修正。

## 5. 验收标准

| 编号 | 验收项 | 判定 |
| --- | --- | --- |
| AC-1 | 目标项目 `tests/detail-tables.test.ts` 含 3 个 `B-STATIC-TABLE` 用例且全部 `ok` | `node --test tests/detail-tables.test.ts` 12/12 通过 |
| AC-2 | 全量测试 **367 项 / 366 通过 / 1 失败**，失败项仍为 `the product exposes only the currently enabled sidebar components` | 与基线 364/363/1 差值符合预期 |
| AC-3 | 目标项目 `git status` 仅新增本需求文档 + `tests/detail-tables.test.ts` 改动 | 逐项复核 |
| AC-4 | 目标项目源码零改动：`git diff --stat -- src scripts` 与备份一致 | 与备份 diff 比对 |
| AC-5 | 目标项目 `npm run build` 仍通过（用例不影响构建，做一次确认） | 退出码 0 |

人工实机验收（目标项目，飞书记录视图插件内，执行人见 D3）：

1. 编辑模板 → 拖入表格 → 输入两行文字（含一个数据源字段） → 保存 → 关闭重开模板，表格内容仍在；
2. 勾选多条记录 → 打印预览，静态表格按每条记录输出，字段替换为对应记录值；
3. 给表格绑定数据源变量后保存，落库模板中 `data` 为空、不含业务记录值（不泄漏）；
4. 双击表格单元格不再出现红色错误浮层，光标进框、内容全选；
5. 右键表格单元格「粘贴」可点，token 落到该单元格，保存后不出现 `@字段名` 明文；
6. 回归：普通文本元素的内联编辑、复制粘贴、撤销均与之前一致。

## 6. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 目标项目工作区已有未提交改动（含上次同步的文件），追加测试时误伤 | 动手前重新导出 `git diff` 备份；只做块级追加，不重排既有用例 |
| 3 个用例依赖目标项目已有的导出（`prepareTemplateForOutput`、`createPrintJobDataSourceTokenCodec`、`getDocumentVariables` 等） | 已逐项核对目标文件 import，全部齐备，**无需改 import** |
| 辅助函数名与既有用例冲突 | 已检查 `scalarJob`/`designerStub`/`memoryRepository` 在目标文件均不存在 |
| 用例断言与目标项目运行时差异（两项目 `data-sources` 虽同源，但 App 层不同） | 用例只调 `bindPrintJob` / `prepareTemplateForOutput` / repository，均与 App.vue 无关 |

## 7. 待确认决策

| 编号 | 待确认 | 建议默认 |
| --- | --- | --- |
| D1 | 需求文档放哪 | 目标项目根目录，同名 `需求-表格组件修复-同步至main.md`（与上一份同步文档并列） |
| D2 | 是否一并修 `App.vue:1102` 的 7 空格缩进 | 不改。纯格式，改动会污染 `git diff` |
| D3 | 实机验收执行人 / 是否构建验证 | 你实机验收；我做测试 + 一次 `npm run build` 确认 |

## 8. 核验证据（命令与结果摘要）

```
diff src/engine/designer-adapter.ts   → 0 行差异（62,466 B 两侧一致）
diff src/core/data-sources.ts         → 0 行差异（16,162 B）
diff src/core/detail-tables.ts        → 0 行差异
diff src/core/template-repository.ts  → 0 行差异
grep canvasRebindFailed src/App.vue   → 目标 1103 行命中，保存重绑逻辑同构
grep -c 'test("B-STATIC-TABLE' tests/detail-tables.test.ts → 源 3 / 目标 0
目标基线 npm test                      → 364 / 363 通过 / 1 既有失败
```

确认 D1-D3 后我按 FR-1、FR-2 执行，源码一行不动。

---

## 9. 执行记录（已完成）

执行时间：2026-11-16 17:58 起。前置备份：`.workbuddy/rollback-backup-20261116-1758/`（改动前 572 行 worktree diff、status 快照、`detail-tables.test.ts.bak`）。

| 动作 | 文件 | 结果 |
| --- | --- | --- |
| FR-1 用例追加 | 目标项目 `tests/detail-tables.test.ts`：+3 个辅助函数（`scalarJob` / `designerStub` / `memoryRepository`）、+3 个 `B-STATIC-TABLE` 用例，117 → 226 行 | 落盘，import 未改动 |
| FR-2 文档同步 | 目标项目 `需求-表格组件修复-同步至main.md` | 落盘 |
| FR-4 源码零改动 | `src/*`、`scripts/*` | 与备份 diff 逐段比对（忽略 CRLF）**完全一致** |

### 9.1 校验结果

| 验收项 | 结果 |
| --- | --- |
| AC-1 单元 | `node --test tests/detail-tables.test.ts` → **12/12 通过**（`ok 10/11/12` 为三个 `B-STATIC-TABLE`） |
| AC-2 全量 | **367 项 / 366 通过 / 1 失败**，失败仍为既有 `designer-components.test.ts:5`（基线 364/363/1，差值 +3/+3/+0） |
| AC-3 工作区范围 | `git status` 新增本需求文档、`tests/detail-tables.test.ts` 改动；其余与本轮无关的未提交项未变 |
| AC-4 源码零改动 | 5 段 `src/scripts` 差异与备份逐段一致（`tr -d '\r'` 后 diff 为空） |
| AC-5 构建 | `npm run build` 通过（仅 webpack 体积告警） |

### 9.2 未做（按 D2/D3 结论）

- 未修正 `src/App.vue:1102` 的 7 空格缩进（纯格式，避免污染 diff）。
- 未提交 git。
- 未做 `designer-components.test.ts:5` 既有红修复。

### 9.3 待人工验证（目标项目实机）

按 5 节人工验收 1-6 条执行，重点是：保存后重开模板表格内容是否仍在、多条记录打印预览是否按记录输出、绑定变量的表格落库是否不含业务记录值。

---

## 9. 执行记录（已完成）

执行时间：2026-11-16 17:58 起。前置备份：`.workbuddy/rollback-backup-20261116-1758/`（改动前 572 行 worktree diff、status 快照、`detail-tables.test.ts.bak`）。

| 动作 | 文件 | 结果 |
| --- | --- | --- |
| FR-1 用例追加 | 目标项目 `tests/detail-tables.test.ts`：+3 个辅助函数（`scalarJob` / `designerStub` / `memoryRepository`）、+3 个 `B-STATIC-TABLE` 用例，117 → 226 行 | 落盘，import 未改动 |
| FR-2 文档同步 | 目标项目 `需求-表格组件修复-同步至main.md` | 落盘 |
| FR-4 源码零改动 | `src/*`、`scripts/*` | 与备份 diff 逐段比对（忽略 CRLF）**完全一致** |

### 9.1 校验结果

| 验收项 | 结果 |
| --- | --- |
| AC-1 单元 | `node --test tests/detail-tables.test.ts` → **12/12 通过**（`ok 10/11/12` 为三个 `B-STATIC-TABLE`） |
| AC-2 全量 | **367 项 / 366 通过 / 1 失败**，失败仍为既有 `designer-components.test.ts:5`（基线 364/363/1，差值 +3/+3/+0） |
| AC-3 工作区范围 | `git status` 新增本需求文档、`tests/detail-tables.test.ts` 改动；其余与本轮无关的未提交项未变 |
| AC-4 源码零改动 | 5 段 `src/scripts` 差异与备份逐段一致（`tr -d '\r'` 后 diff 为空） |
| AC-5 构建 | `npm run build` 通过（仅 webpack 体积告警） |

### 9.2 未做（按 D2/D3 结论）

- 未修正 `src/App.vue:1102` 的 7 空格缩进（纯格式，避免污染 diff）。
- 未提交 git。
- 未做 `designer-components.test.ts:5` 既有红修复。

### 9.3 待人工验证（目标项目实机）

按 5 节人工验收 1-6 条执行，重点是：保存后重开模板表格内容是否仍在、多条记录打印预览是否按记录输出、绑定变量的表格落库是否不含业务记录值。
