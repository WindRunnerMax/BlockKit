# Navigator 插件完善计划

> 前置：`block-clipboard` 计划已完成。剪贴板能力（`editor.clipboard.copy()` / `cut()` / `paste()`）已具备，本计划直接复用。

## 1. 现状

`blocks/x-plugin/src/navigator` 目前只有骨架：

| 文件 | 现状 |
| --- | --- |
| `index.tsx` | `NavigatorXPlugin` 以 `renderBlockWrap` 包装每个块，默认只挂载 `ClipboardNavPlugin` |
| `components/nav-trigger.tsx` | Hover 展示 `icon`，点击进入 `menu` 二级弹层 |
| `components/nav-menu.tsx` | 渲染 `menu` 返回的节点列表 |
| `modules/clipboard.tsx` | 只有一个写死的「测试」菜单项，无任何真实能力 |
| `types/index.ts` | `NavigatorResult` 支持 `icon` / `simple` / `menu`，但 `simple` 未被消费 |
| `utils/schedule.ts` | `WeakMap` 缓存插件结果，无失效机制 |

参考 `~/Project/Packages/DocEditor/packages/plugin/src/doc-toolbar`：

- `DocMenu` 通过 `renderLine` 包装每个块，Hover 展示图标，二级弹层展示菜单
- `renderIcon` 返回 `{ element, config }`，`config` 透传给 Arco `Trigger` 控制定位/延迟
- 每个模块按块类型判断是否展示（`isInCodeBlock` / `isInTableBlock` 等）
- 菜单项点击后聚焦 + 选中 + 关闭弹层

## 2. 目标

1. 补齐默认能力：块操作菜单（复制 / 剪切 / 删除 / 上移 / 下移 / 转为文本）
2. 修正结构问题（缓存失效、`simple` 未生效、options 不可配、只读未处理）
3. 保持 `NavigatorPlugin` 扩展协议不变
4. 对齐 BlocksKit 现有约定（控制器层构造 ops、`/** */` 注释、无新依赖）

## 3. 关键约束（已确认的代码事实）

- **`onNavRef` 依赖 children 首元素是 div，必须保留该依赖，不做变更**（`Trigger` 本身也要求 children 为 `div`）
- `x-core` 无 `Focus` 模块，聚焦需 `selection.set(range, true)` 强制同步 DOM 选区
- `Clipboard` 现已提供 `copy(event?)` / `cut(event?)` / `paste(event)` / `serialize(blocks)` / `deserialize(html)`，**不再需要自行序列化**
- `Perform.atom.move(nodeId, toParentId, index)` 返回 3 条 ops 的数组，需 `state.apply([...])` 批量应用
- `BlockState` 提供 `prev()` / `next()` / `prevSiblingNode()` / `nextSiblingNode()` / `parent` / `index`
- 光标定位：`Range([Entry.create(id, POINT_TYPE.TEXT, offset, 0)])`
- `Trigger` 组件仅支持 `position: "left" | "lt"`，`popupAlign` 为固定偏移，未做视口边界收敛
- `getNavigatorPlugins` 的 `WeakMap` 缓存不随插件变化失效
- `BlockConvert.transform(editor, state, { from, to, merge })` 可复用做「转为文本」

## 4. 变更清单

### 4.1 types（`types/index.ts` / `types/declare.ts`）

- `NavigatorContext` 增加 `state: BlockState`（避免每次从 `block.state` 取）
- `NavigatorResult.icon` 返回值增加 `disabled?: boolean`
- 新增 `NavigatorOptions`：

```ts
type NavigatorOptions = {
  plugins?: NavigatorPlugin[];
  /** 是否启用默认菜单插件, 默认 true */
  enableDefault?: boolean;
  /** 悬浮图标延迟 ms */
  hoverDelay?: number;
  /** 弹层相对图标偏移 */
  popupAlign?: { top: number; left: number };
};
```

### 4.2 utils（`utils/schedule.ts`）

- 缓存失效：`getNavigatorPlugins` 增加 `editor.plugin.current.length` 作为缓存 key 的一部分，插件数量变化时重建
- `simples` 让 `NavTrigger` 在无 `icon` 时回退渲染

### 4.3 组件

**`components/nav-trigger.tsx`**

- `icon` 为空时回退到 `simple` 渲染（`<div class="block-kit-x-nav-icon">`）
- 只读（`state.isReadonly()`）时直接返回 `children`，不包装
- `popupAlign` / `hoverDelay` 从 `NavigatorXPlugin` options 透传
- **`onNavRef` 的 `firstChild` 依赖保持不变**

**`components/nav-menu.tsx`**

- 菜单项统一结构：`<div className="block-kit-x-nav-menu">` + 图标 + 文案，支持 `disabled` / `danger`
- `NavMenu` 接收 `action` 回调，点击后执行并 `closePopup`
- 空菜单时不渲染（避免空弹层）

### 4.4 默认插件（`modules/`）

**`modules/clipboard.tsx`（重写）**

- 复制：`editor.clipboard.copy()`（内部已处理三 MIME 序列化）
- 剪切：`editor.clipboard.cut()`
- 仅当选区存在时展示

**`modules/actions.ts`（新增）**

| 动作 | 实现 |
| --- | --- |
| 删除块 | `atom.remove(parentId, index)`，联动选择 `prev()` 或 `next()` |
| 上移 | `atom.move(nodeId, parentId, max(index - 1, 0))` |
| 下移 | `atom.move(nodeId, parentId, min(index + 1, siblings.length - 1))` |
| 转为文本 | `BlockConvert.transform(editor, state, { from: state.type, to: "text" })` |

- 上移/下移在边界时返回 `disabled`
- 转为文本仅对非 `text` 块展示

**`modules/index.ts`（新增）**

```ts
export const DEFAULT_NAV_PLUGINS: NavigatorPlugin[] = [
  ClipboardNavPlugin,
  BlockActionNavPlugin,
];
```

### 4.5 插件入口（`index.tsx`）

- 默认 `plugins = DEFAULT_NAV_PLUGINS`，`enableDefault: false` 时只保留自定义插件
- `destroy` 保持空实现（无事件监听）
- 保留 `@Priority(9999999)` 保证最外层包装

### 4.6 样式

- `styles/nav-trigger.scss`：`line-height`、禁用态、`lt` 位置圆角
- `styles/nav-menu.scss`：`disabled` / `danger` / 分割线 `block-kit-x-nav-divider`，`min-width: 200px`

## 5. 实施顺序

1. `types` + `utils/schedule`（协议与缓存失效）
2. `nav-trigger` / `nav-menu`（视图能力）
3. `modules/clipboard` 重写 + `modules/actions` 新增
4. `index.tsx` 默认插件装配 + options 透传
5. 样式补全
6. 单测 + 示例站手动回归

## 6. 单测（`blocks/x-plugin/test/navigator/`）

x-plugin 已具备 jest 配置（`jest.config.js` + `test/config/styles.ts`），直接复用。

| 文件 | 覆盖 |
| --- | --- |
| `actions.test.ts` | 删除块后相邻块选择、上移/下移边界与正常移动、转为文本后 `type` 变化 |
| `schedule.test.ts` | `getNavigatorPlugins` 按 `__PRIORITY__renderNavigator` 排序、插件数量变化后缓存重建、`icons` / `simples` / `menus` 分组正确 |
| `clipboard.test.ts` | 复制/剪切调用 `editor.clipboard.copy()` / `cut()`，只读时不展示 |

> 组件层（`nav-trigger` / `nav-menu`）依赖 `Trigger` 与 Portal，单测成本高，走示例站手动回归。

## 7. 示例站手动回归（`examples/website/src/blocks/index.tsx`）

无需改动配置（`new NavigatorXPlugin()` 即启用默认菜单）。验证清单：

1. Hover 块 → 图标出现 → 点击 → 弹层菜单
2. 复制：复制后粘贴到其他块，内容与结构一致（含表格）
3. 剪切：内容消失且可撤销
4. 删除块：块消失，光标落到相邻块
5. 上移/下移：首块/尾块的对应按钮禁用
6. 转为文本：heading / quote / bullet 转为 text 后内容保留
7. 只读模式：图标不出现
8. 撤销重做：每个动作都可正常撤销

## 8. 风险与取舍

- **移动块**：`atom.move` 只做同级相邻移动，不处理跨父级缩进合并
- **只读**：整体隐藏图标，避免暴露操作
- **Trigger 定位**：沿用 `position: left | lt`，不引入新定位算法
- **缓存失效**：用插件数量做 key 是简化方案，若插件被同数量替换（极端场景）不会失效；如需精确可改为在 `plugin.register` 后主动清空 `EDITOR_NAV_PLUGIN_CACHE`
- **不引入新依赖**：复用 `@block-kit/utils`、`@block-kit/x-core`、`@arco-design/web-react/icon`

## 9. 实现记录

### 9.1 最终文件结构

```
navigator/
  index.tsx                    // NavigatorXPlugin, 装配默认插件 + options 透传
  types/index.ts               // NavigatorOptions / NavigatorContext.state / NavigatorIconConfig.disabled
  utils/schedule.ts            // 缓存以插件数量为 key, 数量变化时重建
  components/nav-trigger.tsx   // simple 回退 / 只读隐藏 / options 透传
  components/nav-menu.tsx      // 空菜单不渲染
  modules/index.ts             // DEFAULT_NAV_PLUGINS
  modules/actions.ts           // 纯逻辑: deleteBlock / moveBlockUp / moveBlockDown / convertToText + can* 判定
  modules/actions-menu.tsx     // 菜单 UI, 组合 actions.ts
  modules/clipboard.tsx        // 复制内容菜单项
  styles/nav-trigger.scss      // disabled 态
  styles/nav-menu.scss         // danger / disabled / divider / min-width
```

### 9.2 实现期发现并修复的问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | `atom.move` 在同父节点内移动时，`remove` 与 `insert` 的 ops 合并到同一批，被 `normalizeBatchOps` 相互抵消，块位置不变 | 拆成两次 `state.apply`：先 `atom.remove`，再 `atom.insert` |
| 2 | `BlockConvert.transform` 的 `from` / `to` 是 `keyof BlockModule`，直接传 `state.type`（string）类型不通过 | 显式断言 `state.type as keyof BlockModule` |
| 3 | `actions.tsx` 从 `./actions` 自引用导致循环定义 | 拆成 `actions.ts`（纯逻辑）+ `actions-menu.tsx`（菜单 UI） |
| 4 | `DEFAULT_NAV_PLUGINS` 与自定义插件合并时，若用户传 `plugins` 会覆盖默认插件 | `enableDefault !== false` 时合并 `[...DEFAULT_NAV_PLUGINS, ...custom]` |

### 9.3 单测（`blocks/x-plugin/test/navigator/`）

| 文件 | 用例数 | 覆盖 |
| --- | --- | --- |
| `actions.test.ts` | 9 | 移动边界判定、上移/下移、边界不动、删除后选区落到相邻块、删除首块落到下一块、转为文本、text 块不转换、缺少定义时不转换 |
| `schedule.test.ts` | 6 | 优先级排序、icons/simples/menus 分组、缓存复用、插件数量变化后重建、WeakMap 存储、过滤无 `renderNavigator` 的插件 |
| `clipboard.test.ts` | 6 | 默认插件集合包含、菜单渲染函数存在、复制调用 `clipboard.copy` 并关闭弹层、只读时不复制且加 disabled 类、action 菜单可渲染 |

### 9.4 验证结果

- `pnpm test`（x-plugin）：**4 suites / 35 tests 通过**（table 14 + navigator 21）
- `tsc -p tsconfig.build.json --noEmit` 通过
- ESLint 无告警

## 10. 真实浏览器测试补充（2026-12-13）

### 10.1 验证结果

在 `http://localhost:8080/blocks.html` 上通过 CDP 真实操作验证：

| 动作 | 结果 |
| --- | --- |
| Hover 块 → 图标出现 | ✅ |
| 点击图标 → 菜单弹出（7 项：复制内容 / 复制 / 剪切 / 上移 / 下移 / 转为文本 / 删除） | ✅ |
| 上移 / 下移 | 块索引正确变化，边界时按钮 `disabled` ✅ |
| 删除 | 块数减 1，选区落到相邻块 ✅ |
| 转为文本 | `heading` → `text`，`level` 字段删除 ✅ |
| 复制 / 剪切 | 写入剪贴板，内容正确 ✅ |

### 10.2 测试中发现的额外问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 5 | **侧栏复制/剪切拿到空选区**：点击菜单项时浏览器选区已被清空，`editor.selection.get()` 返回 `null`，复制无内容 | `NavigatorContext` 增加 `restoreSelection`；`nav-trigger` 在图标 `onMouseDown` 时缓存当前选区，菜单动作执行前恢复 |
| 6 | **`TextXPlugin` 未注册 `BlockConvert`**：`BlockConvert.get(editor, "text")` 返回 `undefined`，导致 `BlockConvert.transform` 直接返回 `null`，「转为文本」静默失效 | 新增 `text/types/index.ts` 的 `DEFINE_TEXT_TYPE`，`TextXPlugin` 构造函数注册 |

### 10.3 测试方法说明

- 菜单项点击使用 `element.click()` 而非 CDP `Input.dispatchMouseEvent`：后者与 React 合成事件时序不稳，前者稳定触发 `onClick`
- Hover 需要分多步移动鼠标（先移到远处，再分两次靠近目标块），否则 `mouseenter` 不触发
- 断言以 `window.editor.state` 为准而非 DOM 属性：`data-block-type` 是渲染属性，数据变更后可能滞后

### 10.4 最终校验

- `x-core`：18 suites / 84 tests 通过
- `x-plugin`：5 suites / 38 tests 通过（table 14 + navigator 21 + clipboard paste 3）
- `tsc` 通过，ESLint 无告警

## 11. DocEditor 侧栏 UI 复原（待实现）

> 用户要求：看 `https://windrunnermax.github.io/DocEditor/`（DocEditor 编译后）的 UI 并复原，实现相关块操作。**目录大纲（`doc-anchor`）不需要实现**，重点是块 hover 时左侧出现的图标与点击后的操作菜单。
> 本节只记录调研结论，实现范围待确认后开工。

### 11.1 调研来源

1. **编译后页面**：`https://windrunnermax.github.io/DocEditor/`，Chrome 106 + CDP 抓 DOM/样式/截图（`/tmp/doceditor.png`、`/tmp/doc-anchor.png`）
2. **源码**：`/Users/czy/Project/Packages/DocEditor/packages/plugin/src/doc-toolbar/`（比抓 UI 更权威）

### 11.2 侧栏整体架构（DocEditor `doc-toolbar`）

`DocMenu` 以 `renderLine` 包装每一行，结构为**两层 Arco Trigger 嵌套**：

```
外层 Trigger (position="left", mouseEnterDelay=300, mouseLeaveDelay=300, autoFitPosition=false)
  └─ <div data-doc-toolbar> {children} </div>        // 行内容, 菜单打开时加 .doc-line-hover
  └─ popup:
       内层 Trigger (className="doc-toolbar-trigger", position="left")
         └─ <div class="doc-icon-background">
              <span class="doc-icon-container" onMouseDown=preventDefault onClick=onSelect>
                {HoverIconConfig.element}
              </span>
            </div>
         └─ popup: <TriggerMenu state plugins />    // 真正的操作菜单
```

`DocToolbarPlugin` 协议（三个方法）：

```ts
type DocToolbarPlugin = {
  renderIcon(state): null | { element: JSX.Element; config?: Partial<TriggerProps> };
  renderSignal(state): JSX.Element | null;   // 上区: 一排纯图标按钮
  renderBanner(state): JSX.Element | null;   // 下区: 带文字的列表项
};
```

`TriggerMenu` 把菜单分成两个区域：

```
<div class="doc-trigger-menu" onMouseDown=preventEvent>
  {signalMenu.length > 0 && <div class="doc-trigger-signal-menu">...</div>}
  {bannerMenu.length > 0 && <div class="doc-trigger-banner-menu">...</div>}
</div>
```

### 11.3 Hover 图标规则（`renderIcon`，按块类型）

| 模块 | 图标 | config |
| --- | --- | --- |
| `default-add` | `IconPlus`（空行时） | — |
| `heading` | `IconH1` / `IconH2` / `IconH3`（按 level） | — |
| `quote` | `IconQuote` | — |
| `list` | `IconOrderedList` / `IconUnorderedList` | — |
| `code-block` | `IconCodeSquare` | `{ position: "lt" }` |
| `image` | `IconImage` | `{ position: "lt" }` |
| `flow-chart` | `IconPalette` | `{ position: "lt" }` |
| `react-live` | `IconThunderbolt` | `{ position: "lt" }` |
| `table` | `IconApps` | 带 config |
| `text` | 恒为 `null`（不提供 hover 图标） | — |

`DocMenu` 取**第一个返回非 null 的插件**作为 `HoverIconConfig`，无配置时不包装 `Trigger`。

### 11.4 菜单功能清单

**上区 `signalMenu`（`getWrappedSignalMenu(icon, onClick)` → `.toolbar-signal-menu`，只有图标）**

| 模块 | 功能 |
| --- | --- |
| `text` | 转为文本 |
| `heading` | 转为 h1 / h2 / h3（3 个图标） |
| `quote` | 转为引用块 |
| `list` | 转为有序 / 无序列表 |
| `dividing-line` | 插入分割线 |

**下区 `bannerMenu`（`getWrappedBannerMenu(icon, name, onClick)` → `.toolbar-banner-menu`，图标 + 文字）**

| 模块 | 功能 |
| --- | --- |
| `operation` | **复制 / 剪贴 / 删除**，以及「在下方添加」（二级弹层） |
| `code-block` | 代码块 |
| `flow-chart` | 流程图 |
| `image` | 图片 |
| `hl-block` | 高亮块 |
| `react-live` | ReactLive |
| `table` | 表格[WIP]，带 `TablePicker` 网格选择器（`getWrappedBannerMenuWithTrigger`，`position="right"`） |

`operation` 细节：
- `isEmptyLine` 时整个 banner 返回 `null`
- 复制 = `editor.clipboard.copyNode([element])`；剪贴 = 复制 + 删除；删除 = `Transforms.delete({ at: path, unit: "block" })`（先 `selection.focus()` + `selection.set(path)`，再 `Promise.resolve().then` 延迟执行）
- 「在下方添加」：`<Trigger position="right" popupAlign={{left:10,right:10}}>` 弹出**嵌套的 `TriggerMenu`**，复用 `NEXT_DOC_TOOLBAR_MODULES`（`config/next.ts`，注释说明为避免循环引用而用配置传递）；构造 `nextLineState`（`isBlock:false, isEmptyLine:true, isNextLine:true`），`isNextLine` 时不再嵌套
- 菜单项之间有 `.doc-trigger-menu-cut` 分割线

### 11.5 视觉规格（编译后页面实测）

**hover 图标**

| 元素 | 规格 |
| --- | --- |
| `.doc-icon-background` | `30x30`，背景 `rgb(23,23,26)`（暗色主题），`margin: 0 6px 0 0` |
| `.doc-icon-container` | `30x30`，`display:flex` 居中，`font-size:16px`，`color: rgb(60,126,255)`（蓝），`cursor:pointer`，`border: 1px solid rgb(72,72,73)`，`border-radius:4px`，`box-shadow: 0 0 4px` |

**菜单容器**：`hover-menu-container` 内是 Arco `Menu`（`arco-menu-vertical` / `arco-menu-light`），实测弹出 9 个 `arco-menu-item` + 1 个 `arco-menu-pop-header`（对应「在下方添加」二级）。

**目录大纲（不实现，仅记录以免混淆）**：`.doc-anchor` 是 `position:fixed; top:130px; right:0; width:206px; max-height:600px; overflow:auto; padding:5px 3px`，内部 Arco `Anchor`；条目 `font-size:14px; line-height:21px; padding:4px 8px; margin-bottom:2px`，按层级每级 `margin-left` 加 `10px`；激活项文字 `rgba(255,255,255,0.9)` + `font-weight:500`（普通项 `0.7`）；左侧蓝色竖线 `arco-anchor-line-slider`；点击跳转并同步激活项，滚动联动。**本次不做。**

### 11.6 与 BlocksKit 现状的差距

| 项 | DocEditor | BlocksKit 现状（`navigator`） | 需做 |
| --- | --- | --- | --- |
| Hover 图标 | 按块类型不同图标 + `position` config | 所有块统一 `TextIcon`（来自 `TextXPlugin.renderNavigator`） | 各块插件提供自己的 `icon`，`NavigatorIconConfig` 已有 `position`/`popupAlign` |
| 菜单分区 | signal（图标区）/ banner（列表区） | 单一 `menu` 平铺 7 项 | 扩展 `NavigatorResult` 或由菜单插件自行分组渲染 |
| 块类型转换 | signal 区 6 类转换 | 只有「转为文本」 | 复用 `BlockConvert.transform` 补 heading/quote/bullet/ordered 等 |
| 在下方添加 | 嵌套 TriggerMenu + `isNextLine` | 无 | 新增二级弹层，复用 `insertBreak` 或 `atom.create` |
| 复制/剪切/删除 | `operation` banner | 已有（复制/剪切/删除/上移/下移/转为文本） | 保留，调整到 banner 区 |
| 插入块类型 | code-block/image/flow-chart/hl-block/react-live/table | 无 | 视 BlocksKit 已有块类型决定，不强行引入 DocEditor 特有类型 |
| 图标视觉 | 30x30 带边框/阴影蓝色图标 | `block-kit-x-nav-icon` 30x30 蓝字无边框 | 补边框/阴影/圆角 |
| 焦点保护 | `onMouseDown=preventEvent` + 点击 icon 时 `focus`/`select` | 已 `restoreSelection` 缓存选区 | 增加点击图标选中整块 |

### 11.7 约束与取舍（沿用已有约定）

- **`onNavRef` 依赖 children 首元素是 div，必须保留不变**
- 统一走 `CorePlugin` hook / `NavigatorPlugin` 协议，不新增独立调度层
- 控制器层构造 ops，不直接改 DOM 数据
- 不引入新依赖，复用 `@arco-design/web-react/icon`、`@block-kit/utils`、`@block-kit/x-core`
- 已确认扩展 `Trigger` 支持 `position="right"`（见 11.8）
- HTML 输出只保证标签语义，不输出 `class`

### 11.8 实现范围确认（用户拍板）

| 决策 | 结论 |
| --- | --- |
| 1. `Trigger` 定位 | **扩展** `shared/component/trigger.tsx` 支持 `position="right"`（含 `getPopupPosition` 的 transform） |
| 2. 菜单分区 | **让插件自己渲染**：不扩展 `NavigatorResult` 协议，不加 `signal` / `banner` 字段；现有 `menu` 回调返回的 JSX 由插件内部自行组织两个区域 |
| 3. 插入块类型 | **只做 BlocksKit 已有的**：text / heading / quote / bullet / ordered / code / table；不新建 image / flow-chart / hl-block / react-live 等 DocEditor 特有块 |

## 11.9 实现记录与遗留待办（2026-12-13）

### 11.9.1 本轮已完成

| 项 | 实现 |
| --- | --- |
| `Trigger` 扩展 | `shared/utils/trigger.ts` / `shared/component/trigger.tsx` 支持 `position="right"`：`left` 取 `box.right`，`top` 垂直居中，`transform: translate(0, -50%)` |
| 菜单分区（插件自己渲染） | `modules/actions-menu.tsx` 的 `menu` 自行渲染 `.block-kit-x-nav-trigger-menu`，内含 signal 图标区（7 项）与 banner 列表区（6 项 + 「在下方添加」）；**未改 `NavigatorResult` 协议** |
| 块类型转换 | `actions.ts` 新增 `convertBlock(editor, state, to, merge?)` / `canConvertTo`；signal 区转 text / h1 / h2 / h3 / quote / bullet / ordered |
| 在下方添加 | `actions.ts` 新增 `insertBelow`；二级弹层用 `position="right"` 的 `Trigger`，列出 BlocksKit 已有的 7 类块 |
| Hover 图标按块类型 | text→TextIcon(空块 IconPlus)、heading→H1/H2/H3、quote→IconQuote、bullet→IconUnorderedList、ordered→IconOrderedList、code→IconCodeSquare(lt)、table→IconApps(lt) |
| 图标视觉 | `nav-trigger.scss` 补 1px 边框 / 4px 圆角 / 4px 阴影；`nav-menu.scss` 新增 signal、banner、menu-icon/name/suffix、trigger-inset 样式 |
| 点击图标选中整块 | `nav-trigger.tsx` 的 `onClick` 用 `Entry.create(id, POINT_TYPE.BLOCK)` 设置块级选区并 `closePopup()`，对齐 DocEditor 的 `onSelect` |
| `BlockConvert.transform` 修正 | `toDef` 默认值与 `merge` 显式值会生成冲突 op（`level` 先写 h1 再写 h2，归一化后 h1 胜出）；改为 `merge` 中已有的 key 跳过 `toDef` 插入 |
| 默认插件精简 | `DEFAULT_NAV_PLUGINS` 改为 `[BlockActionNavPlugin]`，移除与「复制」重复的 `ClipboardNavPlugin`（文件保留供自定义使用） |

**单测**：`x-plugin/test/navigator/menu.test.ts`（9 例：菜单分区、signal 7 项、banner 项、只读禁用、在下方添加入口、Trigger 三种 position 与滚动偏移）；`actions.test.ts` 追加 7 例（convert/insert）。
当前：`x-core` 18 suites / 84 tests，`x-plugin` 6 suites / 54 tests，tsc + ESLint 通过。

**浏览器回归**（`localhost:8080/blocks.html` + CDP 真实鼠标）：
- hover 图标出现，按块类型不同（`arco-icon-h1` / `arco-icon` / `arco-icon-h2`），边框/圆角/阴影生效
- hover 图标打开菜单：signal 7 项、banner 6 项、「在下方添加」存在
- signal 转 h2：`text` → `heading` 且 `level: "h2"`
- 真实 hover「在下方添加」弹出右侧二级弹层（7 项：文本/标题/引用块/无序列表/有序列表/代码块/表格），点击插入后块数 15 → 16

### 11.9.2 遗留待办（下次完成）

| # | 问题 | 说明 / 建议 |
| --- | --- | --- |
| 1 | ~~quote / table 未注册 `BlockConvert`~~ | **已修**：`QuoteXPlugin` / `TableXPlugin` 在 `setup()` 中 `BlockConvert.register(DEFINE_*_TYPE)` |
| 2 | **点击图标会关闭整个弹层** | `onClick` 的 `closePopup()` 把 `iconVisible` / `menuPopupVisible` 一起置 false；因此菜单**只能靠 hover 图标打开**，点击图标是「选中整块并关闭」。这与 DocEditor 的 `onSelect` 一致，但交互是否要改成「点击图标打开菜单」需确认 |
| 3 | **多次 `state.apply` 导致撤销多步** | `moveBlock` 拆两次 apply、`insertBelow` 一次、`convertBlock` 一次、`deleteBlock` 一次。尤其移动块需要撤销两次。建议用 `editor.history.batch()` 包住一次用户动作 |
| 4 | **新菜单结构下复制/剪切未回归** | 复制/剪切仍在 banner 区且调用 `restoreSelection()`，但改成 hover 打开菜单后没有重新用浏览器验证；`cacheSelection` 在图标 `onMouseDown` 缓存，hover 打开时不会触发 mousedown，需确认 `restoreSelection` 拿到的还是有效选区 |
| 5 | **`position="right"` 的 popupAlign 语义** | DocEditor 用 `{ left: 10, right: 10 }`，我们的 `popupAlign` 只有 `{ top, left }`，二级弹层用了 `{ top: 0, left: 10 }`。若要完全对齐需扩展 `popupAlign` |
| 6 | **视觉主题差异** | DocEditor 编译后是暗色主题（图标背景 `rgb(23,23,26)`、边框 `rgb(72,72,73)`）；我们用了 Arco CSS 变量随主题适配（亮色实测 `rgb(229,230,235)`）。属有意取舍，如需像素级对齐暗色需单独处理 |
| 7 | ~~`simple` / `icon.disabled` 仍无插件使用~~ | **已修**：`EmptyLineNavPlugin` 提供空行 `simple` 图标；`icon.disabled` 时直接隐藏（不可用项隐藏而非禁用） |
| 8 | **大纲 `doc-anchor` 不做** | 用户明确排除，仅在第 11.5 节记录规格以免混淆 |

### 11.9.3 交互说明（供下次参考）

- CDP 的 `Input.dispatchMouseEvent` 点击与 React 合成事件时序不稳，验证菜单项用 `element.click()`；验证 hover 弹层必须用真实 `mouseMoved` 分两步移动（`element.click()` 不派发 `mouseenter`）
- 断言以 `window.editor.state` 为准，不要用 `data-block-type` 等渲染属性（数据变更后可能滞后）

### 11.10 第二轮修订（侧栏交互对齐 DocEditor）

#### 11.10.1 用户确认的决策

| 项 | 结论 |
| --- | --- |
| 上移 / 下移 | **不需要**，已移除（模块与测试） |
| 代码块 / 表格 banner | 仅「空行」可用（DocEditor `isEmptyLine` 规则），非空行不展示 |
| 空行与非空行 | 空行 hover 展示 `simple` 图标（默认加号），点击直接展开「在下方添加」类型列表；非空行 hover 展示块类型 `icon`，点击选中整块并展开操作菜单 |
| 在下方添加 | 复用一级菜单的插入列表（复用 `BlockConvert` 注册的类型定义），不再额外维护一套列表；二级通过 `NavMenuItem` 的 `popup` 悬浮展开 |
| 不可转换项 | **隐藏**（不渲染），不渲染 disabled 态 |
| `SharedTypes` | 更名为 `z`（`shared/modules/z.ts`，`class Z`，`z.string / z.number / z.array / z.infer`） |
| `Trigger` | 侧栏结构不再依赖 `shared/component/trigger.tsx`：`NavTrigger` 自管理 hover 延时、面板定位（图标右侧 `block-kit-x-nav-aside`）、外部点击关闭；`NavMenuItem` 的二级面板也自行 hover 展开 |
| core | **不改 core**（`x-core` / `packages/core` 的暂存改动为其他工作，与本计划无关） |

#### 11.10.2 本轮实现文件

```
navigator/
  components/nav-trigger.tsx   // 自管理 hover 图标 + 侧栏面板，空行/非空行分支
  components/nav-menu.tsx      // NavMenuItem (含二级 popup) + NavMenuDivider
  modules/actions-menu.tsx     // BlockActionNavPlugin: signal (可转换类型) + banner (复制/剪切/删除/在下方添加)
  modules/empty-line.tsx       // EmptyLineNavPlugin: 空行 simple 图标
  modules/actions.ts           // isEmptyBlock / deleteBlock / canConvertTo / getConvertibleKeys / convertBlock / convertToText / insertBelow / insertAtRoot / canInsertBlock
  modules/index.ts             // DEFAULT_NAV_PLUGINS = [BlockActionNavPlugin, EmptyLineNavPlugin]
  styles/nav-trigger.scss      // hover 图标 + 侧栏面板样式
  styles/nav-menu.scss         // 菜单卡片、signal 图标区、banner 列表、二级面板
shared/modules/
  block-convert.ts             // getConvertibleKeys: 对比源/目标类型定义字段判定可转换
  z.ts                         // 原 shared-types.ts（SharedTypes -> z）
shared/utils/
  block-create.ts              // insertBlocksAt / isEmptyBlock: 按类型定义构造新块
```

#### 11.10.3 块转换规则（`BlockConvert.getConvertibleKeys`）

- 源类型定义 `fromDef` 的每个字段都必须存在于目标类型定义 `toDef` 中（`fromKeys.every(k => k in toDef)`），否则转换会丢失字段（如 text 的 `delta` 转入只有 `type` 的 quote），视为不可转换 → 菜单里隐藏
- 转换 op 由 `BlockConvert.transform` 对比两份定义生成：删除 `toDef` 不存在的字段、补齐源定义缺失的目标默认字段、合并 `merge`
- `z` 只声明字段与默认值：`z.string(default?) / z.number(default?) / z.array(default?)`，`z.infer<typeof DEFINE>` 推导可选/必填字段

#### 11.10.4 测试

- `x-plugin/test/navigator/`：`actions.test.ts` / `menu.test.ts` / `clipboard.test.ts` / `schedule.test.ts` 按新规则更新，**4 suites / 33 tests 通过**
- 已移除上移/下移相关用例；新增空行转换复用、不可转换隐藏、只读不渲染菜单等断言
- `tsc -p tsconfig.json --noEmit`、ESLint（`src/navigator` 等）通过（仅剩仓库既有无关告警：`packages/plugin/src/emoji`、`packages/utils/src/env.ts`）

### 11.11 第三轮修订（simple / menu 类型划分与视觉实测）

用户反馈（浏览器实测截图）问题与修复：

| 项 | 问题 | 修复 |
| --- | --- | --- |
| 浮动图标错位 | `.block-kit-x-nav-aside` 缺少定位样式，占满整行并与块内容换行 | `nav-trigger.scss` 增加 `.block-kit-x-nav { position: relative }`、`.block-kit-x-nav-aside { position: absolute; top: 0; right: 100%; margin-right: 8px; z-index: 1000 }`，图标回到块左侧外沿（实测图标 x=295 vs 块 x=333） |
| 面板尺寸/背景 | 面板占满整行、无卡片背景 | `.block-kit-x-nav-panel` 绝对定位在图标右侧 `left: calc(100% + 4px)`，卡片样式（bg-2 背景 + 4px 圆角 + 阴影）；菜单项宽 242、高 198 |
| hover 离开即收起 | 鼠标移入菜单时图标消失 | `onBlockLeave` 延迟 200ms 隐藏 + `onAsideEnter/onAsideLeave` 维持展开；菜单打开时点击外部关闭 |
| simple / menu 类型划分 | 只有代码块和表格是 menu 类型，其他块都是 simple 类型 | 类型协议收敛为 `simple`(hover 图标) + `menu`(面板内容)；7 个块插件 `renderNavigator` 统一改为 `simple`；`BlockActionNavPlugin` 为所有非空块提供 `menu` 面板（signal 可转换项 + 复制/剪切/删除/在下方添加）；空行由 `EmptyLineNavPlugin` 的 simple 加号 + `InsertList` 处理 |
| 图标视觉 | 图标过小无边框 | `.block-kit-x-nav-icon` 恢复 30x30、1px 边框、4px 圆角、4px 阴影、16px 字号 |

实测（Chrome headless + CDP，`http://localhost:8080/blocks.html`）：
- hover 块 → 图标出现在块左侧（`x=295,y=103`），不占行高
- 点击图标 → 面板出现在图标右侧（`x=329,y=103`，242x198），选中整块
- 空行 → 图标为加号，点击展开「在下方添加」类型列表
- 测试：navigator 4 suites / 33 tests 通过；tsc / ESLint 通过

### 11.12 第四轮修订（恢复 Trigger 侧栏 + 对齐 DocEditor 面板）

用户要求：恢复原 `Trigger` 的侧面面板实现，只做功能；「在下方添加」应展开独立的新侧栏（复用一级面板），不能朝内（右侧）内嵌展开；面板尺寸按 DocEditor 参数。

| 项 | 调整 |
| --- | --- |
| 侧栏实现 | 抛弃自研 hover 容器，恢复 `shared/component/trigger.tsx` 的侧栏方案：外层 `Trigger` hover 图标 → 内层 `NavMenu` 以 `position="left"` 在图标左侧展开面板；空行使用内层 `Trigger` 展示 `InsertList` |
| 侧栏方向 | 面板统一在块左侧展开（`position="left"`），不再向块内/右侧展开 |
| 在下方添加 | `NavMenuItem.popup` 改为独立的 `Trigger position="left"` 面板：hover 该项时在一级面板更左侧展开新的独立侧栏（复用同一插入列表渲染，`renderInsertList`），并对视口左边缘做了 clamp（`alignLeft = 8 + 240 - rect.left`） |
| 面板尺寸 | 对齐 DocEditor `doc-trigger-menu`：`width: 240px`、`padding: 7px`、`bg-1` + 1px 边框 + 4px 圆角 + 4px 阴影；signal 区 `border-bottom` 分割线、项 `margin: 4px 8px; padding: 0 6px`；banner 项 `margin: 5px 0; padding: 5px 10px`；图标项 `font-size: 16px` |
| 图标 | 保持 30x30、边框/圆角/阴影（对齐 `doc-icon-container`） |

浏览器实测（1440x900 Chrome CDP）：
- hover 块 → 图标 `x=298,y=102,30x30`，块 `x=333,y=103`
- 点击图标 → 面板 `x=50,y=3,240x228`（图标左侧），signal 区与 banner 区由分割线分隔
- hover「在下方添加」→ 二级面板 `x=8,y=66,240x273`（一级面板左侧贴边）
- 截图 `/tmp/bk-final.png` 形态与 DocEditor 一致

测试：navigator 4 suites / 33 tests；tsc / ESLint 通过。

### 11.13 第五轮修订（hover 展开、面板对齐 DocEditor、H1/H2/H3 拆分）

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| 普通文本块 hover 也是 `+` | `TextPlugin` 的 simple 对 `text` 总返回 `TextIcon`(旧图标) + `EmptyLineNavPlugin` 的 simple 加号兜底 | `EmptyLineNavPlugin` simple 改为 Arco `IconPlus`（与 DocEditor「在下方添加」+ 同款，尺寸继承 `.block-kit-x-nav-icon` 16px）；`TextPlugin` simple 仅对**非空** text 块返回 `T` 图标（`shared/icons/text.tsx` 改为 DocEditor `icons/text.tsx` 的 T 字形 path）；空 text 块不返回，由 `IconPlus` 兜底 |
| 面板里多出一条横线 | signal 区 `.block-kit-x-nav-signal-menus` 自带 `border-bottom`，actions-menu 又插了一条 `NavMenuDivider` | 去掉 signal 后的 `NavMenuDivider`，只保留 `border-bottom` 一条分割线 |
| 图标/菜单区域尺寸不对 | signal 项写死 30×30、居中；菜单项间距与 DocEditor 不一致 | 对齐 DocEditor 实测：`.block-kit-x-nav-signal-menu` `margin: 4px 8px; padding: 0 6px; font-size:16px; line-height:24px`（实际渲染约 28×24）；`.block-kit-x-nav-menu` `margin: 5px 0; padding: 5px 10px; font-size:14px`；`.block-kit-x-nav-banner-menus` `padding-top:2px`；面板 `width:240px; padding:7px;` 边框/圆角/阴影对齐 `doc-trigger-menu` |
| hover 不展开、要点击才展开 | 图标点击才 `setMenuPopupVisible(!menuPopupVisible)`，且点击与选中耦合 | 图标 `onMouseEnter` 打开面板、`onMouseLeave` 延迟 200ms 收起（给移入面板的缓冲，面板 onMouseEnter 会清除）；点击图标只做选中整块（DocEditor `onSelect` 语义） |
| H2 / H3 不显示 | signal 按「块类型」渲染，heading 只有一个 key，`BLOCK_META[heading]` 只有 H1 | `renderSignalList` 对 `heading` 拆成 3 项 `HEADING_SIGNAL_ITEMS`（h1/h2/h3，`merge.level` 分别为 h1/h2/h3），其余目标类型保持一项 |

浏览器实测（`localhost:8080/blocks.html`，1440×900）：
- hover 文本块 → 出现 T 图标；鼠标移到图标上**无需点击**即展开侧栏面板
- 面板 signal 区：`标题1 / 标题2 / 标题3 / 无序列表 / 代码块 / 有序列表`（text 当前类型自身不出现，不可转换类型隐藏）
- banner 区：`复制 / 剪切 / 删除 / 在下方添加`，仅一条分割线
- 空文本块 → 图标为 `+`（IconPlus）

测试：navigator 4 suites / 33 tests 通过；tsc / ESLint 通过。

### 11.14 第六轮修订（恢复 Trigger 原生 hover 保持，修复图标→菜单消失）

用户反馈：从 icon 移动到 menu 上整个面板消失；旧实现（commit 738bbcd）不会这样。

**根因**：上一轮给图标 `IconDom` 加了手写 `onMouseEnter/onMouseLeave` + 200ms 定时器 `setMenuPopupVisible(false)`，当鼠标移出图标进入菜单时这个定时器不会被取消，导致面板被关掉。而 `Trigger` 本身已提供保持机制：popup 节点自带 `onMouseEnter={onPopupMouseEnter}`（清除 leave timer）与 `onMouseLeave={onPopupMouseLeave}`。

**修复**（`nav-trigger.tsx` / `nav-menu.tsx`）：
- 去掉图标上的手动 hover 定时器与 `menuPopupVisible` 状态
- 内层 `Trigger`（`NavMenu` 与空行 `InsertList` 的 Trigger）改为 `uncontrolled`：hover 图标自动展示菜单；popup 节点的 `onPopupMouseEnter` 清除 leave timer，鼠标移到菜单上保持展开
- `click` 图标只做选中整块（`Entry BLOCK`），不再 toggle 菜单
- 菜单动作执行后 `closePopup()` 走外层 `Trigger` 的 `setIconVisible(false)`，面板与图标一起收起

浏览器实测（`localhost:8080/blocks.html`，Chrome CDP）：
1. hover 块 → 图标出现
2. hover 图标 → 菜单展开（2 个 trigger popup：图标 + 菜单）
3. 鼠标从图标分步移动到菜单 → 菜单保持打开
4. 移出到远处 → 菜单 + 图标关闭
5. 在菜单上点击「复制」→ 菜单与图标关闭（动作已执行）

测试：navigator 4 suites / 33 tests 通过；tsc / ESLint 通过。
