# 需求文档：右键菜单粘贴数据源能力同步至 duowei-print-bitable-main

- 版本：v1（待确认，未改动任何目标项目文件）
- 日期：2026-11-16
- 状态：**待确认**
- 源项目：`D:/项目/打印宝/duowei-print-bitable-sidebar`
- 目标项目：`D:/项目/打印宝/duowei-print-bitable-main/duowei-print-bitable-main`（注意外层还有一层同名目录与 `duowei-print-bitable-main2026.zip`）
- 关联文档：`需求-右键菜单粘贴数据源.md`（源项目，已实施完成）

---

## 1. 背景与目标

「右键菜单粘贴数据源」能力已在源项目实施完成并通过构建/测试。本次要求把这套能力同步到目标项目，且**不影响目标项目现有功能**。

核验后需要先说明一个事实：**目标项目的代码改动其实已经在位**（11-13 已落盘，App.vue 提示语 11-16 17:12 补上），本次真正缺的是**需求文档**与**回归用例**。因此本需求的重心从「搬代码」转为「补齐文档+用例，并对已有同步结果做一次可复现的验收」。

## 2. 现状核验（已完成，只读，未改动目标项目）

### 2.1 已同步项

| 项 | 目标项目位置 | 核验方式 | 结论 |
| --- | --- | --- | --- |
| 构建期 loader（单元格焦点解数组） | `scripts/designer-table-loader.cjs:17-22` `patchTableCellInlineEditor` | 读文件 | 在位 |
| 构建期 loader（右键菜单粘贴接管） | `scripts/designer-table-loader.cjs:37-47` `patchCanvasPasteMenu` | 读文件 | 在位 |
| 粘贴桥接 + 右键目标识别 + 编辑态插入 | `src/engine/designer-adapter.ts` | 两项目 `diff` | **0 行差异，完全一致**（62,466 B） |
| 剪贴板载荷 / 数据源准备 | `src/core/data-sources.ts` | 两项目 `diff` | 0 行差异 |
| 复制成功提示语（右键文案） | `src/App.vue:1907-1908` | 读文件 | 在位 |
| webpack 接线（dev/prod 同一份配置） | `record-view/webpack.config.cjs:35-39` | 读文件 | 在位，`/web-component-.*\.js$/` → loader |
| 引擎版本与补丁锚点 | `vue-print-designer@1.7.39`，`web-component-zZPzxxzQ.js` | 脚本统计 | 三个锚点各出现 **1 次**，loader 不会 throw |

补充：`src/core/template-generator.ts` 两项目也 0 差异；`src/components/designer-components.ts` 仅差 1 行注释（同为隐藏条形码/二维码入口），与本次无关。

### 2.2 缺口项

| 缺口 | 说明 | 影响 |
| --- | --- | --- |
| 需求文档缺失 | 目标项目根目录无 `需求-右键菜单粘贴数据源.md`，`docs/` 下也无对应记录（`docs/adr` 已到 ADR-0029） | 目标项目无该能力的来龙去脉与决策记录 |
| 回归用例缺失 | `tests/designer-adapter.test.ts` 无 `B-TABLE-EDIT-01`（单元格焦点解数组）与 `B-TABLE-EDIT-02`（菜单粘贴接管），也无 `createRequire` 引入 loader | 引擎升级导致 loader 断言失效时，只有构建报错，测试层无信号 |
| 表格静态行用例 | `tests/detail-tables.test.ts` 少 3 个 `B-STATIC-TABLE`（属「表格内容保存丢失」需求） | **本次不纳入**，见 4.1 |

### 2.3 目标项目基线（改动前）

- `npm test`：**362 项，361 通过，1 失败**。
  唯一失败为 `tests/designer-components.test.ts:5`「the product exposes only the currently enabled sidebar components」，原因是组件清单已隐藏 barcode/qrcode/line/rect 而用例未同步，**属既有红，与本次无关**。
- `git status`：目标项目工作区已有 9 个文件未提交改动（`app.json`、`record-view/block.json`、`scripts/designer-table-loader.cjs`、`src/App.vue`、`src/engine/designer-adapter.ts`、`src/core/data-sources.ts`、`src/core/template-generator.ts`、`src/components/designer-components.ts`、`tests/designer-components.test.ts`），另有 3 个 `- 副本` 未跟踪文件。本次同步内容散落其中，提交前需要区别对待。

### 2.4 源项目侧异常（需一并确认）

源项目 `D:/项目/打印宝/duowei-print-bitable-sidebar/scripts/` **当前为空目录**，`git status` 显示 `D scripts/designer-table-loader.cjs`，但 `webpack.config.cjs:30` 仍按该路径引用 loader。
→ 意味着**源项目当前 `npm run dev` / `npm run build` 会因 loader 路径不存在而失败**。需要确认这是「已整体迁移到 main 后有意删除」还是「误删需恢复」。

## 3. 需求条目（FR）

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| FR-1 | 把 `需求-右键菜单粘贴数据源.md` 同步到目标项目（位置见 D1），内容保持源项目定稿版（含实施记录 11 节） | P0 |
| FR-2 | 在目标项目 `tests/designer-adapter.test.ts` 补 `createRequire` 引入与 `B-TABLE-EDIT-01`、`B-TABLE-EDIT-02` 两个用例，断言口径与源项目完全一致 | P1 |
| FR-3 | 同步后校验：`npm test` 数量从 362 增至 364、通过数从 361 增至 363，无新增失败；`npm run build` 通过；`record-view/dist` 产物含 `__duoweiPasteDataSourceReady` | P0 |
| FR-4 | 不修改目标项目 `src/App.vue` 的任何现有逻辑（两项目 App.vue 差异 675 行，目标项目含 automation/host 等模块，整体覆盖会破坏功能） | P0 |
| FR-5 | 不修改 `src/engine/designer-adapter.ts`、`src/core/data-sources.ts`、`scripts/designer-table-loader.cjs`（已一致或已在位）；如校验发现偏差，只做单点对齐并单独说明 | P0 |
| FR-6 | 不引入 `patch-package` / `postinstall`，继续沿用构建期 loader 机制；不触碰 `node_modules` | P0 |
| FR-7 | 不改动 `automation-block`、`automation-service`、纸张尺寸、记录视图等其他模块 | P0 |

## 4. 边界（不做）

### 4.1 明确不做

- 不做「表格内容保存丢失」修复的用例同步（`B-STATIC-TABLE`）：代码在目标项目已一致，但该需求另有文档，混入会让本次验收口径不清。
- 不做 `SPEC-UX-13` / designer-components 既有红修复（风险与收益不匹配，且属其他需求）。
- 不做 `- 副本` 临时文件的清理与提交。
- 不做目标项目未提交改动的提交动作（除 D4 明确要求）。

### 4.2 不覆盖的既有差异

目标项目 `src/App.vue` 与源项目存在 675 行结构性差异（automation、host、记录视图入口等），属两项目定位不同导致，**不是待同步内容**。

## 5. 验收标准

| 编号 | 验收项 | 判定 |
| --- | --- | --- |
| AC-1 | 目标项目根目录（或 D1 指定位置）存在需求文档，章节完整 | 文件存在 + 目录可读 |
| AC-2 | `tests/designer-adapter.test.ts` 含两用例，原始产物断言（裸 `inlineEditorRef.value`、`store.clipboard.length === 0`）先通过再断言补丁 | `npm test` 输出两用例 `ok` |
| AC-3 | 全量测试：364 项 / 363 通过 / 1 失败（仍为既有 designer-components） | 与基线差值符合预期 |
| AC-4 | `npm run build` 通过；`record-view/dist/assets/*.js` 含 `__duoweiPasteDataSourceReady` 与 `Array.isArray` 守卫 | 脚本检索命中 |
| AC-5 | 目标项目 `git diff` 仅新增 1 个文档 + 1 个测试文件的追加行，无其他源码变更 | `git status` 复核 |
| AC-6 | 源项目文件不受影响（本次不改源项目） | `git status` 复核 |

人工实机验收（目标项目，飞书记录视图插件内，需 D5 确认执行人）：

1. 数据源复制字段 → 右键文本组件，「粘贴」可点；点击后光标进框、token 落在末尾；
2. 右键未选中的文本组件可直接粘（自动补选中）；
3. 右键表格单元格可粘，保存后不出现 `@字段名` 明文；
4. 未复制字段时菜单仍灰；锁定元素/只读模板不可粘；
5. 连续粘贴两次得到两个 token，`Ctrl+Z` 可回退；
6. 回归：复制元素后粘贴元素仍走原生 `store.paste`。

## 6. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 目标项目工作区已有 9 项未提交改动，误伤会污染他人在途工作 | 动手前 `git diff > 备份`，只做追加写入；提交交给 D4 决定 |
| 两项目 App.vue 差异大，若按「整体覆盖」思路同步会删掉 automation 等功能 | 本需求明确**不碰 App.vue**（FR-4），文件复制只针对文档与测试 |
| 测试插入位置与目标文件结构不同（目标项目无纸张尺寸相关用例） | 只追加两个 `test(...)` 块 + 1 行 import，不动既有用例 |
| 引擎升级导致 loader 断言 throw | 现有 `split(...).length !== 2` 断言会在构建期立即报错，属预期保护 |
| 源项目 loader 缺失 | 已列 D3，确认后单独处理 |

## 7. 决策记录

| 编号 | 待确认 | 结论 |
| --- | --- | --- |
| D1 | 需求文档放哪 | **目标项目根目录，同名 `需求-右键菜单粘贴数据源.md`** |
| D2 | 是否补 ADR | 不补 |
| D3 | 源项目 `scripts/designer-table-loader.cjs` 缺失 | **从目标项目同名文件复制恢复**（内容一致） |
| D4 | 是否顺带提交 git | **不提交**，只留工作区改动 |
| D5 | 实机验收执行人 | 你侧实机验证；我负责构建 + 测试 + 产物校验 |

## 8. 核验证据（命令与结果摘要）

```
diff src/engine/designer-adapter.ts            → 0 行差异
diff src/core/data-sources.ts                  → 0 行差异
diff src/core/template-generator.ts            → 0 行差异
diff src/components/designer-components.ts     → 1 行（注释）
diff src/App.vue                               → 675 行（结构性差异，非待同步）
grep patchCanvasPasteMenu scripts/…loader.cjs  → 命中（37/51 行）
grep PASTE_BRIDGE_READY src/engine/…adapter.ts → 命中（66/91 行）
引擎锚点统计                                    → 3 个锚点各 1 次
npm test（目标项目基线）                        → 362 / 361 通过 / 1 既有失败
```

确认 D1-D5 后我按 FR-1、FR-2 执行，其余保持不动。

---

## 9. 执行记录（已完成）

执行时间：2026-11-16 17:40 起。前置备份：`.workbuddy/rollback-backup-20261116-1740/main-worktree.diff`（目标项目改动前 572 行 diff）、`main-status.txt`。

| 动作 | 文件 | 结果 |
| --- | --- | --- |
| FR-1 文档同步 | 目标项目 `需求-右键菜单粘贴数据源.md`（新增，17,044 B） | 落盘 |
| FR-2 回归用例 | 目标项目 `tests/designer-adapter.test.ts`：+1 行 `createRequire` 引入、+3 行 loader 加载、+2 个 `test` 块 | 落盘 |
| D3 源项目恢复 | 源项目 `scripts/designer-table-loader.cjs`（从目标项目复制，4,442 B） | `git status` 由 `D` 变 `M`（相对 HEAD +48 行） |
| FR-5 源码零改动 | `src/engine/designer-adapter.ts`、`src/core/data-sources.ts`、`scripts/…loader.cjs`、`src/App.vue` | 未改动 |

### 9.1 校验结果

| 验收项 | 结果 |
| --- | --- |
| AC-2 两用例 | `ok 6 B-TABLE-EDIT-01`、`ok 7 B-TABLE-EDIT-02`（单文件 57/57 通过） |
| AC-3 全量测试 | **364 项 / 363 通过 / 1 失败**，失败仍为既有 `designer-components.test.ts:5`，与基线一致（基线 362/361/1） |
| AC-4 生产构建 | `npm run build` 通过（仅体积告警）；`record-view/dist/assets/866.55e93787.js` 含 `__duoweiPasteDataSourceReady` 与 `Array.isArray(...)?…focus()` 守卫；`main.eaab578a.js` 含宿主桥接 |
| AC-5 工作区范围 | `git status` 仅新增本需求文档 + `tests/designer-adapter.test.ts` 改动；其余 8 项为改动前既有未提交内容 |
| D3 源项目 loader | `node -e require(...)` 可加载，输出含单元格守卫与菜单桥接标记 |

### 9.2 待人工验证（目标项目实机）

按 5 节人工验收 1-6 条在飞书记录视图插件内确认，重点是：右键未选中元素能否自动补选中、token 落点是否在末尾、表格单元格保存后是否残留 `@字段名` 明文。
