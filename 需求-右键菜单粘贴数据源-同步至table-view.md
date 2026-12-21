# 需求：右键菜单「粘贴」数据源 同步至 duowei-print-bitable-table-view

日期：2026-11-16
目标项目：`D:/项目/打印宝/duowei-print-bitable-table-view`
源项目：`D:/项目/打印宝/duowei-print-bitable-sidebar`（已实现并验证）
状态：待确认，未改动目标项目任何文件

---

## 1. 目标

让数据表视图插件（table-view）的画布右键菜单「粘贴」也能直接粘贴数据源字段，与侧边栏插件（sidebar）行为一致：复制字段 → 右键文本组件或表格单元格 → 点「粘贴」→ 光标落在编辑框内并插入 `@字段名`，保存时自动转成持久 `@字段ID`。

## 2. 目标项目现状核验（只读）

**结论：与 main 那次不同，这次是真的未同步，必须移植代码。**

| 检查项 | 结果 |
| --- | --- |
| 引擎版本 | `vue-print-designer@1.7.39`，`web-component-zZPzxxzQ.js` 2,507,179 字节 |
| 菜单锚点 | `disabled: unref(store).clipboard.length === 0,` 出现 **1 次**；`unref(store).paste(getPasteTarget(...))` 出现 **1 次** → 与 sidebar 完全一致，可直接打补丁 |
| `scripts/designer-table-loader.cjs` | 仅 30 行，**只有表格创建补丁**；无 `patchTableCellInlineEditor`、无 `patchCanvasPasteMenu` |
| `table-view/webpack.config.cjs:70` | 已引用该 loader（`test: /web-component-.*\.js$/` + include `vue-print-designer/dist`），dev/prod 共用同一份配置 → 补丁会双环境生效 |
| `src/engine/designer-adapter.ts` | 与 sidebar **HEAD** 忽略行尾后仅差 **12 行**（workspace chrome 样式：隐藏「设置」按钮 + 纸张尺寸选项过滤，属 table-view 自己已有的改动）；**无任何粘贴桥接** |
| `src/core/data-sources.ts` | 与 sidebar **HEAD 完全一致**（0 行差异）→ 粘贴链路所需依赖齐备 |
| `installDataSourceEditingLifecycle` | 签名与 sidebar 完全一致，且 `App.vue:909` 已安装并传入 `onError`（`数据源内容未能同步`）→ 粘贴失败提示可直接复用 |
| `App.vue:1726` 复制提示语 | 仍是旧文案「请选中文本组件后粘贴」/「请双击表格数据行的单元格后粘贴」 |
| `tests/` | 282 项 **全部通过**（0 失败）；`tests/designer-monaco-loader.test.ts` 已确立 loader 单测范式（`createRequire` + 读真实产物 + `assert.throws`），可照此新增用例 |
| git 工作区 | 已有未提交改动：`designer-components.ts`（22 行）、`designer-adapter.ts`（12 行样式）、`dist` 产物删除等 → 本次只做加法，不带入其他改动 |

## 3. 移植清单（精确到函数）

### 3.1 `scripts/designer-table-loader.cjs`

新增 `patchCanvasPasteMenu()` 与四个常量（照抄 sidebar 定稿）：

| 项 | 内容 |
| --- | --- |
| 置灰锚点 | `                  disabled: unref(store).clipboard.length === 0,\n` → 追加 `&& !(globalThis.__duoweiPasteDataSourceReady && globalThis.__duoweiPasteDataSourceReady())` |
| 点击锚点 | `                    unref(store).paste(getPasteTarget(clickX.value, clickY.value));\n` → 前置 `if (globalThis.__duoweiPasteDataSource && globalThis.__duoweiPasteDataSource()) { showMenu.value = false; return; }` |
| 断言 | 两个锚点各要求 `split().length === 2`，否则 `throw`（引擎升级时构建报错，不静默失效） |
| 调用位置 | `module.exports` 开头调用，与既有的表格创建补丁**互不依赖**（那段 `fieldsStart` 早退逻辑完全不动） |

### 3.2 `src/engine/designer-adapter.ts`（4 处增量）

| 位置 | 内容 | 约行数 |
| --- | --- | --- |
| 模块常量区 | `PASTE_BRIDGE_READY` / `PASTE_BRIDGE_RUN` / `DATA_SOURCE_PASTE_TTL`、`DataSourcePasteTarget` / `DataSourcePasteBridge` 类型、`activePasteBridge` + `setPasteBridge()` + `releasePasteBridge()` | +44 |
| `DesignerDataSourceState` | `clipboardAt?: number` | +1 |
| `rememberCopiedDataSource()` | 写入 `state.clipboardAt = Date.now()` | +3 |
| `installDataSourceEditingLifecycle()` | 右键粘贴链路：`handleContextMenu` 记录右键落点、`readyToPaste`（剪贴板 + 10 分钟 TTL + `data-read-only` + 元素 `locked` + 目标须为文本框/单元格）、`openInlineEditor`（必要时补 mousedown/mouseup 选中再派发 dblclick，等 textarea ≤8 帧）、`insertAtEnd`（`execCommand("insertText")`，失败降级 `setRangeText` + `InputEvent`）、光标竞态恢复、`pendingBindings` 登记；卸载时移除监听并释放桥接 | +165 |

**不新增任何 token 转换逻辑**：插入的是 `@字段名` 文本，失焦/保存时仍由既有 `synchronizeDesignerDataSources` / `toPersistentTemplate` 转成 `@字段ID`，与 Ctrl+V 完全同一条链路。

### 3.3 `src/App.vue`

`copyDataSource()` 的提示语改为（与 sidebar 一致）：

```ts
status.value = source.id.includes(".__duowei_column_")
  ? `已复制“${source.label}”，右键表格单元格选择“粘贴”即可`
  : `已复制“${source.label}”，右键文本组件选择“粘贴”即可`;
```

### 3.4 `tests/` 新增 loader 用例

新增 `tests/designer-paste-menu-loader.test.ts`（照 `designer-monaco-loader.test.ts` 的写法）：

- 断言**原始产物**仍是裸判定（`disabled: unref(store).clipboard.length === 0,` 出现 1 次）——引擎变了能被抓到；
- 断言 loader 输出已含 `__duoweiPasteDataSourceReady()` 与 `__duoweiPasteDataSource()`，且原判定不再以裸形式存在；
- 断言表格创建补丁仍生效（`mode: "custom"` 存在），确保新增补丁没破坏既有行为。

## 4. 与本需求耦合的一处决策：是否连带移植 focus 补丁

右键粘贴到**表格单元格**时，宿主会主动派发 `dblclick` 让引擎进入内联编辑，而引擎 1.7.39 在 `startCellInlineEdit` 里对 `ref_for` 数组调用 `_b.focus()`，必然抛 `TypeError`：

- **不移植** `patchTableCellInlineEditor`：功能可用（textarea 已渲染，且 table-view 已有 `handleTableDoubleClick` 兜底 focus），但 **dev 下每次右键粘贴单元格都会弹红屏**；因为本需求把「用户偶尔双击」变成「每次粘贴必触发」，观感比现在更差。
- **移植**：多 22 行 loader 代码 + 1 个锚点断言，红屏消失。

我倾向**带上**——它是本需求的功能性依赖，不属于夹带其他需求。最终由 D1 决定。

## 5. 明确不移植（避免范围扩散）

| 项 | 原因 |
| --- | --- |
| 表格静态行修复（`data-sources.ts` 32 行 + adapter `hasBoundTableVariable` + `App.vue` 保存后重绑） | 独立缺陷（保存后表格内容丢失），与右键粘贴无关；table-view 的 `data-sources.ts` 目前等于 sidebar HEAD，一旦带入就要连用例一起搬 |
| 图片加载失败降级（`patchStitchedImageFailure`） | 独立缺陷（`[object Event]` 红屏），与粘贴无关 |
| 打印质量 `setPrintQuality("ultra")`、纸张尺寸选项过滤 | table-view 已有自己的 chrome 样式（就是那 12 行差异），不能覆盖 |
| 批量相关（batch-* 模块） | 两项目功能集合不同，不涉及 |
| `main` 项目 | 本轮只同步 table-view |

## 6. 实施步骤

1. 备份目标项目工作区（`git diff` + status 快照）到 sidebar 的 `.workbuddy/rollback-backup-*`；
2. 改 loader（新增 `patchCanvasPasteMenu`，按 D1 决定是否同时加 `patchTableCellInlineEditor`）；
3. 改 adapter 四处增量（严格插入，不动既有 12 行样式差异）；
4. 改 `App.vue` 提示语；
5. 新增 loader 用例；
6. `npm run check` → `npm test` → `npm run build`，校验产物含 `__duoweiPasteDataSourceReady`；
7. 按 D2/D3/D4 决定是否补 ADR / CHANGELOG / 发布灰度。

## 7. 验收标准

| 编号 | 项 | 判据 |
| --- | --- | --- |
| AC-1 | loader 输出 | 原裸判定消失、桥接标记存在、表格创建补丁（`mode: "custom"`）仍在 |
| AC-2 | 新增用例 | loader 用例通过；引擎升级导致锚点变化时 `throw` 能被用例覆盖 |
| AC-3 | 全量测试 | 从 **282/282/0** 变为 **283/283/0**（D1 选「带 focus 补丁」则再 +1 用例） |
| AC-4 | 类型检查 | `npm run check` 通过 |
| AC-5 | 构建 | `npm run build` 通过；`table-view/dist/assets/` 中 `web-component-*` chunk 含 `__duoweiPasteDataSourceReady`，主 chunk 含桥接 |
| AC-6 | 实机（人工） | ①复制字段→右键文本组件，「粘贴」可点，光标进框且 token 落末尾；②右键未选中组件也能粘（自动补选中）；③右键表格单元格粘到该格，保存后无 `@字段名` 明文；④未复制时仍置灰；⑤锁定元素/只读不可粘；⑥连续粘两次得两个 token；⑦`Ctrl+Z` 可回退；⑧复制元素后粘贴元素仍走原生逻辑 |

## 8. 风险

| 风险 | 说明 | 处置 |
| --- | --- | --- |
| 两项目画布 DOM 差异 | table-view 是 block 视图，画布更窄，但 `.element-wrapper[data-element-id]` / `td[data-field][data-row-index]` 由同一引擎产物生成，结构一致 | 实机验证 ①③；异常时只调 `openInlineEditor` / 落点识别两处 |
| 右键落点识别失败 | 引擎菜单不记录落点，靠 `contextmenu` 捕获；若 table-view 有额外遮罩层拦截事件 | 实机确认；必要时改为在 `pointerdown` 记录 |
| 工作区已有未提交改动 | `designer-components.ts`、`designer-adapter.ts` 12 行样式、`dist` 删除 | 只做插入式改动，逐段比对确认未触碰他人改动 |
| 发布流程 | `AGENTS.md` 要求改完默认发布到灰度企业 `F225904757` 并验证正式页面；且要求工作区有其他改动时用「准确的最新线上源码隔离发布」 | 由 D4 决定本轮是否发布；若发布，遵循 `duowei-print-release` 技能，只合入本次修改 |
| 引擎升级 | 锚点变化即构建 `throw` | 与既有 loader 同一机制 |

## 9. 决策记录（已确认 2026-11-16）

| 编号 | 决策项 | 结论 |
| --- | --- | --- |
| D1 | 是否连带移植 `patchTableCellInlineEditor` | **带上**。本需求会主动派发 dblclick，不修则每次右键粘贴单元格必触发 `_b.focus is not a function` 红屏 |
| D2 | 文档落法 | **新增 `docs/adr/ADR-0032-画布右键粘贴数据源桥接.md`**，并同步更新 `CHANGELOG.md` |
| D3 | 是否更新 `CHANGELOG.md` | **更新**（随 D2 一并执行，项目惯例） |
| D4 | 是否按 `AGENTS.md` 发布灰度 `F225904757` | **先不发布**。本轮做到 check / test / build 全绿并交付产物，实机验收通过后再单独指示 |
| D5 | 是否提交 git | **不提交**，改动留在工作区供审阅 |

### 9.1 因 D1 追加的改动

`scripts/designer-table-loader.cjs` 除 `patchCanvasPasteMenu()` 外，同时新增 `patchTableCellInlineEditor()` 与 `CELL_EDITOR_*` 常量（照抄 sidebar 定稿）：

- 锚点：`      (_b = inlineEditorRef.value) == null ? void 0 : _b.focus();` + `      (_c = inlineEditorRef.value) == null ? void 0 : _c.select();`
- 改法：把 ref 目标换成 `Array.isArray(inlineEditorRef.value) ? value[value.length - 1] : value`
- 断言：`source.split(CELL_EDITOR_BEFORE).length !== 2` 即 `throw`

对应验收追加：AC-1 需同时确认 `Array.isArray(inlineEditorRef.value)` 守卫存在；AC-3 测试数 +2（粘贴 loader 用例 + focus loader 用例）。

**注意**：`patchStitchedImageFailure()`（图片加载失败降级）仍**不移植**，与 D1 无关。

---

## 10. 执行记录（已完成）

执行时间：2026-11-16 19:15 起。前置备份：`.workbuddy/rollback-backup-20261116-1915/`（改动前 worktree diff、status 快照、`designer-adapter.ts.bak`、`designer-table-loader.cjs.bak`、`App.vue.bak`）。

| 动作 | 文件 | 结果 |
| --- | --- | --- |
| loader 三个补丁 | 目标项目 `scripts/designer-table-loader.cjs` | +48 行：`patchTableCellInlineEditor()` + `patchCanvasPasteMenu()` 及其常量，在 `module.exports` 开头串联；表格创建补丁一行未动（diff 无删除行） |
| 桥接常量与类型 | `src/engine/designer-adapter.ts` | +38 行：`PASTE_BRIDGE_READY` / `PASTE_BRIDGE_RUN` / `DATA_SOURCE_PASTE_TTL`、`DataSourcePasteTarget` / `DataSourcePasteBridge`、`activePasteBridge` + `setPasteBridge()` + `releasePasteBridge()` |
| 剪贴板时间戳 | 同上 | `clipboardAt?: number`（+1）、`rememberCopiedDataSource()` 写入 `Date.now()`（+3） |
| 右键粘贴链路 | 同上 | +161 行（`handleContextMenu` / `readyToPaste` / `openInlineEditor` / `insertAtEnd` / 光标恢复 / `pendingBindings` 登记），卸载时移除监听并 `releasePasteBridge`（+2） |
| 提示语 | `src/App.vue` | ±4 行：改为「右键文本组件 / 右键表格单元格选择“粘贴”即可」 |
| 回归用例 | 新增 `tests/designer-paste-menu-loader.test.ts` | 4 条：桥接生效且原生 `store.paste` 保留、focus 守卫注入、表格创建补丁不受影响、锚点漂移即 throw |
| 文档 | 新增 `docs/adr/ADR-0032-画布右键粘贴数据源桥接.md`；`CHANGELOG.md` 追加同日条目 | 落盘 |

### 10.1 校验结果

| 验收项 | 结果 |
| --- | --- |
| AC-1 loader 输出 | 菜单桥接注入、`Array.isArray` 守卫注入、`mode: "custom"` 仍在、裸判定与裸 focus 均零残留；未引入图片降级补丁 |
| AC-2 新增用例 | 4/4 通过 |
| AC-3 全量测试 | **286/286 通过**（基线 282，+4） |
| AC-4 类型检查 | `npm run check` 通过 |
| AC-5 构建 | `npm run build` 通过（仅既有三项 webpack 体积/性能告警）；`866.ca8cea37.js` 含菜单桥接与 focus 守卫，`main.0d4ba808.js` 含宿主桥接，产物无裸 `disabled: unref(store).clipboard.length === 0,` |
| 工作区范围 | 仅新增 loader / App.vue / 测试 / ADR / CHANGELOG 五处；`designer-components.ts`（22 行）、`webpack.config.cjs`、既有 adapter 样式段（`button[title="设置"]`、纸张选项过滤）均未被改动 |

### 10.2 未做（按 D4/D5）

- 未上传、未发布灰度 `F225904757`；
- 未提交 git；
- 未改动 `designer-monaco-loader.cjs` 与 BUG-0015 相关文件。
