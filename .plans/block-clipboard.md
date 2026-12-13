# 基于块的剪贴板 API 计划

> 前置：Navigator 的计划暂缓，先完成本计划。剪贴板实现参考 `packages/core/src/clipboard`（主包实现），但必须精简、且是**基于块**的。

## 1. 现状调研

### 1.1 主包实现（`packages/core/src/clipboard`）

- `index.ts`：`Clipboard` 类，监听 `COPY` / `CUT` / `PASTE`
  - `onCopy`：从选区拼 `Delta`（跨行补末尾 EOL 行属性）→ `Copy.copy`
  - `onCut`：先 `onCopy` 再 `perform.deleteFragment`
  - `onPaste`：优先级 `TEXT_DOC(application/x-block-kit)` > files > `TEXT_HTML` > `TEXT_PLAIN`
- `modules/copy.ts`：`copy(delta, event)` 序列化为三种格式
  - `TEXT_PLAIN`：`getFragmentText(html)`
  - `TEXT_HTML`：`serializeHTML(html)`
  - `TEXT_DOC`：`JSON.stringify(delta.ops)`
  - `serialize(delta)`：以 `EOL` 切行，每个 op 派发 `CALLER_TYPE.SERIALIZE`，非块级根节点补 `<p>`
  - 写剪贴板：有 `event` 用 `Clipboard.writeDataTransfer`，否则 `execCopyCommand` + `selection.focus()`
- `modules/paste.ts`：`applyDelta` 派发 `WILL_PASTE_DELTAS` → `perform.insertFragment`；`deserialize` 后序遍历派发 `CALLER_TYPE.DESERIALIZE`
- `utils/serialize.ts` / `utils/deserialize.ts`：`serializeHTML` / `getFragmentText` / `BLOCK_TAG_SET` / `isMatchBlockTag` 等

### 1.2 块编辑器现状（`blocks/x-core/src/clipboard`）

- 只有 `onPaste`，且只处理 `TEXT_PLAIN` → `perform.insertText`
- **没有** copy / cut / 序列化 / 反序列化，`TEXT_DOC` 未定义
- `Clipboard` 已在 `BlockEditor` 中实例化（`editor.clipboard`），`COPY` / `CUT` / `PASTE` 原生事件已在 `NativeEvent.bind` 中挂载，只是 Clipboard 未监听 `COPY` / `CUT`
- `CorePlugin` 已预留 `serialize?` / `deserialize?` / `willSetToClipboard?` / `willApplyPasteDelta?` 四个 hook（`P.Any` 参数，未定型）
- `Plugin.call(key, payload)` 按优先级升序执行，返回值可替换 context

### 1.3 可复用的现成能力

| 能力 | 位置 |
| --- | --- |
| `serializeHTML` / `getFragmentText` / `getTextContent` | `@block-kit/core` 已导出 |
| `BLOCK_TAG_SET` / `isMatchBlockTag` / `isMatchHTMLTag` / `applyMarker` / `applyLineMarker` | `@block-kit/core` 已导出 |
| `Clipboard.write` / `writeDataTransfer` / `execCopyCommand` / `writeText` | `@block-kit/utils` |
| `TSON.parse` / `TSON.stringify` | `@block-kit/utils` |
| `editor.lookup.getFragment(range)` → `Block[]`（子树展开） | `x-core` 现成 |
| `editor.perform.deleteFragment` / `insertText` / `insertBreak` | `x-core` 现成 |
| `editor.model.getBlockNode(state)` → 块 DOM | `x-core` 现成 |
| `editor.schema`（`void` / `mark` / `block` / `inline` 集合，`schema.schema` 为块规则） | `x-core` 现成 |

## 2. 设计原则

1. **精简**：不照搬主包「按 op 逐个派发 SERIALIZE」的细粒度管线；块编辑器以**块**为单位，一个块产出一个 DOM 容器
2. **基于块**：剪贴板数据的单位是 `Block[]`（含 `parent` / `children` 结构），而非扁平 `Delta`；`TEXT_DOC` 存 `Block[]`
3. **双向对称**：`Block[] → { plain, html, doc }` 与 `{ plain, html, doc } → Block[]` 对称
4. **可扩展**：直接复用 `CorePlugin` 的 `serialize` / `deserialize` / `willSetToClipboard` / `willApplyPasteDelta` hook，把 `P.Any` 收窄为具体类型，各块插件自行实现
5. **回退可用**：即使没有任何插件实现序列化，纯文本块也能正确复制粘贴（默认 `<p>` + `text/plain`）
6. **不引入新依赖**

## 3. 数据协议

### 3.1 剪贴板 MIME

| Key | 内容 | 用途 |
| --- | --- | --- |
| `application/x-block-kit-block` | `TSON` 序列化的 `Block[]` | 编辑器内部精确往返 |
| `text/html` | 块序列化后的 HTML | 跨应用（Word/浏览器） |
| `text/plain` | 块的纯文本（块间 `\n`） | 兜底 / 纯文本目标 |

> 不复用主包的 `application/x-block-kit`，避免两个包互相粘贴时协议不兼容（Delta vs Block[]）。若需要互通，后续单独计划处理。

### 3.2 核心类型（`blocks/x-core/src/clipboard/types/index.ts`）

```ts
/** 剪贴板数据格式 */
export type ClipboardData = {
  [TEXT_PLAIN]: string;
  [TEXT_HTML]: string;
  [TEXT_BLOCK]?: string; // application/x-block-kit-block
};

/** Block => HTML */
export type SerializeContext = {
  /** 目标块 */
  state: BlockState;
  /** 已序列化的 HTML 容器（默认由内部创建） */
  html: Node;
};

/** HTML => Block */
export type DeserializeContext = {
  /** 当前 HTML 节点 */
  html: Node;
  /** 父 HTML 节点（用于列表等依赖父级的判定） */
  parent: Node | null;
  /** 已产出的 Block（按顺序，后写 parent/children） */
  blocks: Block[];
  /** 文件（粘贴图片等） */
  files?: File[];
};

/** Block[] => Clipboard */
export type CopyContext = {
  blocks: Block[];
  /** 序列化结果，可被插件替换 */
  html: DocumentFragment;
  /** 额外 MIME */
  extra?: O.Map<string>;
};

/** Clipboard => Block[] */
export type PasteContext = {
  blocks: Block[];
  /** 原始事件 */
  event: ClipboardEvent;
};
```

### 3.3 插件 hook（`CorePlugin`）

- 统一走 `CorePlugin` hook，不新增独立插件类型
  - 序列化：`CorePlugin.serialize(context: SerializeContext)`
  - 反序列化：`CorePlugin.deserialize(context: DeserializeContext)`
  - 复制前：`CorePlugin.willSetToClipboard(context: CopyContext)`
  - 粘贴前：`CorePlugin.willApplyPasteDelta(context: PasteContext)`
  - 这些 hook 已在 `CorePlugin` 中声明为 `P.Any`，本计划将其参数类型收窄为上述具体类型（改动 `implement.ts` 与 `types/context.ts`）
- 优先级沿用 `@block-kit/utils` 的 `DEFAULT_PRIORITY`，由 `Plugin.getPriorityPlugins` 统一排序（升序）
- 调度：复用 `editor.plugin.call(CALLER_TYPE.SERIALIZE | DESERIALIZE | WILL_SET_CLIPBOARD | WILL_PASTE_DELTAS, context)`，与主包一致，无需额外的 `WeakMap` 缓存
- `x-plugin` 中需要剪贴板能力的块插件（quote/bullet/code 等）直接实现上述 hook 即可，不再需要单独的 `ClipboardXPlugin` 注册层
- **同名不同义约定**：`SerializeContext` / `DeserializeContext` / `CopyContext` / `PasteContext` 在 `packages/core`（主包，按 op 派发）与 `blocks/x-core`（按块派发）中同名但语义不同，靠包名隔离，**不做类型合并**。两边各自在 `types/index.ts` 定义，互不 import

## 4. 模块拆分（`blocks/x-core/src/clipboard`）

```
clipboard/
  index.ts                 // Clipboard: 监听 COPY/CUT/PASTE, 对外 copy()/cut()/paste()/serialize()/deserialize()
  types/index.ts           // 上述类型 + TEXT_BLOCK 常量
  modules/copy.ts          // Block[] -> { plain, html, doc }, 写剪贴板
  modules/paste.ts         // { plain, html, doc } -> Block[], 应用到编辑器
  utils/serialize.ts       // 块 DOM 序列化 / 纯文本提取
  utils/deserialize.ts     // HTML -> Block[] 的遍历骨架
```

### 4.1 `Clipboard`（`index.ts`）

- 构造：`this.editor.event.on(COPY/CUT/PASTE)`（补上现有的 COPY/CUT）
- `public copy(event?: ClipboardEvent)`：取 `selection.get()` → `lookup.getFragment(sel)` 得 `Block[]` → `copyModule.copy(blocks, event)`
- `public cut(event?: ClipboardEvent)`：`copy(event)` 后 `perform.deleteFragment(sel)`
- `public paste(event: ClipboardEvent)`：从 `event.clipboardData` 读取 → 依次尝试 `TEXT_BLOCK` / `TEXT_HTML` / `TEXT_PLAIN` → `pasteModule`
- `public serialize(blocks: Block[])` / `public deserialize(html: string)`：暴露给 Navigator 菜单与测试直接调用
- 只读判断：`state.isReadonly()` 时 paste 直接返回

### 4.2 `Copy`（`modules/copy.ts`）

精简版流程（约 80 行）：

1. `const fragment = serializeBlocks(editor, blocks)`（见 4.4）
2. `context = { blocks, html: fragment, extra: {} }`，派发 `willSetToClipboard`（复用 `CorePlugin` 现有 hook，参数改为 `CopyContext` 类型）
3. `plain = getFragmentText(fragment)`，`html = serializeHTML(fragment)`，`doc = TSON.stringify(blocks)`
4. 三个 MIME **始终全部写入**：`TEXT_BLOCK` 是内部往返的保真通道，不允许因块类型而省略
5. 有 `event` → `Clipboard.writeDataTransfer`；否则 `Clipboard.write`（内部已有 `navigator.clipboard` 回退）

### 4.3 `Paste`（`modules/paste.ts`）

1. 解析优先级：
   - `TEXT_BLOCK` → `TSON.parse<Block[]>`（内部往返，保真度最高）
   - `TEXT_HTML` → `DOMParser` → `deserialize`（跨应用粘贴，包括从飞书复制）
   - `TEXT_PLAIN` → `split("\n")` 每行生成一个 `{ type: "text", delta: [{ insert: line }] }`
   - 飞书私有的 `docx/text` **不解析**，走 HTML 路径即可（`<h1>` 等语义标签能正确还原）
2. 派发 `willApplyPasteDelta`（复用 `CorePlugin` hook，参数 `PasteContext`）
3. 应用：把 `Block[]` 插入到当前选区位置，行为对齐飞书实测（见第 10 节）
   - 折叠选区 + 单行纯文本 → 在光标处 `delta` 插入（不新建块）
   - 折叠选区 + 多行 → 首行插入当前块，其余行拆成新块插到当前块之后；当前块光标后的内容归到最后一个新块
   - 块内全选 / 跨块选区 → 删除选中范围后，按上述规则插入
4. 空 `blocks` 直接返回

> 已按飞书实测确认四条主路径，见第 10 节，不再留 TODO。

**粘贴应用的具体实现要点**：

- **多块插入的 index**：`atom.insert(parentId, index, childId)` 一次只插一个，`normalizeBatchOps` 会按 `SIDE.RIGHT` 做 transform。连续插入 N 个块到同一 parent 时，必须**逐个递增 index**（`index`, `index+1`, ...），否则后续 op 会被 transform 掉。禁止「每个块单独 `apply` 一次」（会拆成 N 条 history 记录）
- **多行拆分不能复用 `insertBreak`**：`insertBreak` 拆出的「光标后内容」放在新块，但飞书语义是放在**最后一个**新块。需要自己写：拆首块 → 中间 N-2 个纯新块 → 尾块承接剩余内容
- **id 重写两遍遍历**：`TEXT_BLOCK` 里的 `parent` / `children` 是旧 id。先建「旧 id → 新 id」的 `Map`，再按树序遍历重写所有 `parent` 与 `children` 引用。漏一处会导致 `EditorState` 报 `Block "xx" missing child "yy"`
- **块级选区粘贴**：先 `deleteFragment` 再插入，插入位置取**删除后第一个剩余块的 `index`**。注意 `deleteFragment` 在「首块是文本」时会把尾块内容合并进首块，在「首块是块级」时会保留首块内容，插入点需要基于删除后的实际状态计算

### 4.4 序列化骨架（`utils/serialize.ts`）

```ts
serializeBlocks(editor, blocks: Block[]): DocumentFragment
```

- 以 `blocks` 的**树序**（`parent` / `children`）遍历，根节点为 `parent === ""` 的块
- 每个块：`context = { state, html: document.createDocumentFragment() }`
  - 依次调用 `CorePlugin.serialize`，`context.html` 被插件填充则视为已接管
  - 无插件接管 → 默认：文本块输出 `<p>` + 文本节点（按 `delta` 拼接，叶标记暂不处理）；容器块输出 `<div>` + 递归子块
- 拼接 `plain`：`getFragmentText`（已导出，块级标签自动补 `\n`）

### 4.5 反序列化骨架（`utils/deserialize.ts`）

```ts
deserializeHTML(editor, html: string): Block[]
```

- `DOMParser` 解析后，对 `body` 的每个**顶层子节点**创建块（一个顶层块级元素 = 一个块）
- 每个块：`context = { html: node, parent, blocks, files }`
  - 依次调用 `CorePlugin.deserialize`，`context.blocks` 被插件填充则视为已接管
  - 无插件接管 → 默认：`<p>`/`<div>` 等块级元素 → `{ type: "text", delta: [{ insert: textContent }] }`
- 纯文本回退：`text.split("\n")` → 每行一个 `{ type: "text", delta: [{ insert: line }] }`
- **首块类型继承**：`deserialize` 只负责产出「内容块」，不关心粘贴目标。是否让首块继承当前块类型（如粘贴到 heading 中间），由 `Paste` 的应用逻辑统一决定，避免两处逻辑打架

### 4.6 插件调度

- 不新增调度层，直接使用 `editor.plugin.call(CALLER_TYPE.SERIALIZE | DESERIALIZE | WILL_SET_CLIPBOARD | WILL_PASTE_DELTAS, context)`
- 优先级由 `Plugin.getPriorityPlugins` 统一处理（`DEFAULT_PRIORITY = 100` 升序），与主包一致
- 无需 `WeakMap` 缓存，也避免了 Navigator 那种「缓存不随插件变化失效」的问题

## 5. 插件侧实现（`blocks/x-plugin/src`）

不新增 `ClipboardXPlugin`，改为在**各块插件内部**实现 `CorePlugin` 的剪贴板 hook：

| 插件 | serialize | deserialize |
| --- | --- | --- |
| `text` | `<p>` | `p` / `div` → `text` 块 |
| `heading` | `<h1..h3>` | `h1..h3` → `heading` 块（`h4~h6` 降级为 text） |
| `quote` | `<blockquote>` + 子块 | `blockquote` → `quote` 块 + 子块 |
| `bullet` | `<ul><li>`（真实嵌套） | `ul > li` → `bullet` 块 |
| `ordered` | `<ol start>` + `<li>` | `ol > li` → `ordered` 块（读 `start`） |
| `code` | `<pre><code>` | `pre` → `code` 块 |
| `table` | `<table><tbody><tr><td>` | `table` → 表格块 + 单元格块 + 文本块三层结构 |

> 首版做 `text` / `heading` / `quote` / `bullet` / `ordered` / `code` / `table`。HTML 输出只关心**标签语义**（`<h1>` / `<p>` / `<blockquote>` / `<ul>` / `<ol>` / `<pre>` / `<table>`），不输出 `class`，与 `packages/core` 主包 `Copy.serialize` 的行为保持一致（主包默认就是 `<p>` + 插件接管标签）。

### 5.1 table 的实现要点

- **`parseTable` 放在 `x-plugin/src/table/utils/parse.ts`**，不放进 `x-core`。原因：表格的 `size` / `config` 是 `x-plugin` 定义的块数据契约，`x-core` 不应感知具体块类型
- `serialize`：按 `size` 二维展开，`config[i]` 输出 `colspan` / `rowspan` / `width`，单元格文本取子文本块 delta 拼接
- `deserialize`：`parseTable` 先按网格占位（`colSpan` / `rowSpan` 覆盖的位置填空文本），再生成 `table` → `table-cell` → `text` 三层块，`children` 引用用局部 `cellIds` 数组保证一致
- **`TableXPlugin` 构造函数接收可选 `editor`**（`constructor(editor?: BlockEditor)` + `super(editor)`），便于单测直接 `new TableXPlugin(editor)`，生产路径仍由 `plugin.register` 静态注入

## 6. 与 Navigator 的衔接

- Navigator 的「复制 / 剪切」菜单直接调用 `editor.clipboard.copy()` / `editor.clipboard.cut()`，无需重复实现
- Navigator plan 中「剪贴板序列化只能简化」的风险项，在本计划完成后解除

## 7. 实施顺序

1. `types` + `CorePlugin` hook 类型收窄（协议骨架）
2. `utils/serialize` / `utils/deserialize`（默认文本块往返，先跑通）
3. `modules/copy` + `modules/paste`（COPY/CUT/PASTE 事件接入）
4. `Clipboard` 对外 API（`copy` / `cut` / `paste` / `serialize` / `deserialize`）
5. `x-plugin` 各块插件实现 `serialize` / `deserialize` hook（heading / quote / bullet / ordered / code / table）
6. 示例站手动回归：块内复制、跨块复制、复制到外部、从外部粘贴、纯文本粘贴、剪切、撤销重做

## 8. 单测

### 8.1 `blocks/x-core/test/clipboard/`

- `serialize.test.ts`：块 → HTML / 纯文本，`TEXT_BLOCK` MIME，HTML 往返
- `paste.test.ts`：四条主路径（单行块中插入 / 多行块中拆分 / 块尾追加 / 跨块替换），对齐第 10.2 节实测结果
- `table.test.ts`：**只测 core 协议**——块级选区复制得到完整子树、粘贴到文本块中间保留结构、块级选区粘贴替换原块

### 8.2 `blocks/x-plugin/test/table/clipboard.test.ts`（新增）

x-plugin 新增独立的 jest 配置（`jest.config.js` + `test/config/styles.ts`），`moduleNameMapper` 把 `@block-kit/x-core` / `@block-kit/x-json` / `@block-kit/x-react` / `@block-kit/utils` 等直接映射到源码目录，无需先构建。

覆盖：
- `parseTable`：普通表格 / `colspan` / `rowspan` / `width` / `th`
- `serializeTable`：输出 `<table><tbody><tr><td>`，`colspan` / `width` 正确透传
- `deserializeTable`：块顺序 `table → table-cell → text → table-cell → text`、非 table 节点返回 `false`、`parent` / `children` 引用一致
- `TableXPlugin` hook：非表格块 `serialize` 返回 `false` 且不产出 DOM、表格块返回 `true`、`deserialize` 命中、`serialize → deserialize` 往返文本一致

运行方式：`cd blocks/x-plugin && pnpm test`（`package.json` 已补 `test` 脚本）。

## 9. 风险与取舍

- **id 映射**：`TEXT_BLOCK` 中保存的是复制时的 id，粘贴时必须重新生成 id 并重写 `parent` / `children`，否则与目标编辑器冲突
- **行内标记**：首版序列化只处理纯文本内容，叶级 `bold` / `link` 等标记在 HTML 中暂不输出（`TEXT_BLOCK` 内部往返仍完整）；行内标记的 HTML 序列化依赖主包插件体系，后续单独计划
- **表格**：`TEXT_BLOCK` 与 `TEXT_HTML` 双向均已支持（`table` / `colspan` / `rowspan` / `width`），但单元格内只保留纯文本，单元格内的富文本标记（加粗等）在 HTML 往返中丢失；合并单元格的覆盖位置在 `deserialize` 时填充为空文本占位，与 `size` 二维结构对齐
- **协议隔离**：`application/x-block-kit-block` 与主包 `application/x-block-kit` 不互通，两个编辑器互相粘贴走 HTML 路径
- **只读**：paste 在只读时直接返回；copy/cut 允许（cut 只读时不删除）
- **浏览器焦点依赖**：`execCommand('copy')` 在 Chrome 里只有在「选区起点位于可编辑区域」时才返回 `true`（实测飞书页面 `document.execCommand('copy')` 返回 `false`，但页面自己的 copy handler 仍被合成事件触发）。因此 `Clipboard.copy()` 必须优先走 `ClipboardEvent` 的 `clipboardData`，`execCopyCommand` 仅作兜底
- **粘贴无法用合成事件覆盖真实链路**：`ClipboardEvent` 合成的 `clipboardData` 能命中页面 handler，但真实 Cmd+V 依赖系统剪贴板与焦点，自动化测试需分别验证两条链路

## 10. 飞书实测结论（2026-12-13，Chrome 106 + CDP）

测试环境：`https://my.feishu.cn/wiki/Nf1lwC4euir0JgkaRt1cv4f8nYu`（有头 Chrome + `--remote-debugging-port`，复用真实登录态）。文档结构：`page` / `heading3` / `quote_container` / `text` × N / `whiteboard` / `back_ref_list`。

### 10.1 复制协议（跨块选中 h1 + text 后触发 copy）

| MIME | 内容 |
| --- | --- |
| `docx/text` | 自定义格式，HTML 中以 `<span data-lark-record-data="...">` 承载 JSON：`{ rootId, text: { initialAttributedTexts: { text: {"0": "..."}, attribs: {"0": "*0+4"} }, apool: {...} }, type: "heading1", selection: [...], payloadMap, isCut }` |
| `text/html` | `<meta charset="utf-8"><div data-page-id="..." data-lark-html-role="root"><h1 class="heading-1 ace-line old-record-id-...">H1标题</h1></div>` |
| `text/plain` | `H1标题` |

要点：
- HTML 是**干净的结构化块标签**（`<h1>`），带 `class="heading-1"`，用 `data-page-id` 标记根
- 自定义 MIME 里存的是「记录数据」，包含 `attribs`（字符区间 → 属性索引）与 `apool`（属性池），是飞书内部的富文本压缩表示
- 跨块选中时 `selection` 数组逐块记录 `{ id, type, selection: { start, end }, recordId }`

### 10.2 粘贴行为（四种场景）

| 场景 | 输入 | 结果 |
| --- | --- | --- |
| 块中间、单行 | 光标在 `12312312312ABC` 中间，粘贴 `XX` | `1231231XX2312ABC`：**原地插入，块类型不变** |
| 块中间、多行 | 光标在 `1231231XX2312ABC` 中间，粘贴 `AAA\nBBB\nCCC` | 拆成 4 块：`1231231X`（heading3，光标前部分）/ `AAA` / `BBB` / `CCC`（均为 text）/ `X2312ABC`（text，光标后部分）。**首块保留原类型，后续行与尾块降级为 text** |
| 块尾、多行 | 光标在 heading3 末尾，粘贴 `E1\nE2` | 原块不变，其后新增 `E1` / `E2` 两个 text 块 |
| 块内全选 | 选中整个 text 块内容，粘贴 `REPLACED` | 原地替换为 `REPLACED`，块类型与数量不变 |
| 跨块选区 | 选中 text1 全文 → text2 前 2 字符，粘贴 `MERGE` | 选区范围内所有块被删除，合并为单个 `MERGE` text 块 |

### 10.3 对实现的影响

1. **`perform.insertText` 可直接复用**：单行粘贴在光标处插入，正好是 `delta.retain(offset).insert(text)` 的语义，无需新建块
2. **多行粘贴需要「拆分当前块 + 顺序插入新块」**：参考 `perform.insertBreak` 的拆分逻辑（`retain(start).delete(rest)` + `slice(start, len)`），但 `insertBreak` 只拆出一个新块，多行需要循环拆 N 次；同时要处理「光标后内容归到最后一个新块」而不是留在原块
3. **首块保留类型、后续降级 text**：多行粘贴时首行留在原块（继承 heading/quote 类型），其余行用 `{ type: "text", delta: [...] }`，尾块也是 `text`。这与飞书一致，也与「块编辑器的最小惊讶原则」一致
4. **跨块选区粘贴 = 先删后插**：`perform.deleteFragment(sel)` 后再按折叠选区规则插入，`deleteFragment` 已处理首尾块的合并与中间块的删除
5. **复制内容不需要 `attribs`/`apool`**：我们的 `TEXT_BLOCK` 直接存 `Block[]`（`delta` 已是结构化 op 数组），比飞书的压缩表示更直接；HTML 输出只保证**标签语义**（`<h1>` / `<p>` 等），不输出 `class`，与 `packages/core` 主包一致

### 10.4 测试方法

- **粘贴协议**：通过 `ClipboardEvent` 合成 `paste` 事件（`DataTransfer` 写入 `text/html` / `text/plain`），派发到 `document.activeElement`，命中飞书自身 handler，行为与真实操作一致
- **复制协议**：通过 `ClipboardEvent` 合成 `copy` 事件，读取事件对象的 `clipboardData.types` 与 `getData()`
- **注意**：`execCommand('copy')` 与真实 Cmd+C 在飞书页面返回 `false`（焦点在 `page-block` 而非文本编辑器），不可作为自动化入口
- 以上仅作调研手段，不进入仓库

## 11. 实现期发现并修复的问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | `lookup.getFragment` 对单个 Block Entry 返回 `null`（`Range.isCollapsed` 为 `true`），导致选中整块复制失败 | 改为只拦截「文本选区折叠」：`if (at.isCollapsed && at.isTextRange) return null` |
| 2 | `rewriteIds` 原地改 id 后再查 map，第二次迭代读到已被改过的 id | 先记录 `originIds` 数组，按索引对齐重写 |
| 3 | `toTextBlock` 重新生成 id，父节点 `children` 引用断链 | 保留原 id，交给 `rewriteIds` 统一处理 |
| 4 | 子块被重复挂到顶层（`table-cell` / `text` 同时出现在 root 和 table 子树） | 只插入「父节点不在本次集合内」的块 |
| 5 | 容器块作为首块时，光标后内容被拆成独立块 | 首块非文本时，容器块整体插入，光标后内容留在原块 |
| 6 | 多块 `atom.insert` 合并到同一批时，`normalizeBatchOps` 按 `SIDE.RIGHT` transform 导致 `children` 索引错乱 | 拆成「文本变更 → 块创建 → 逐块插入」三次独立 `apply`，每次基于最新状态计算 `index` |
| 7 | 块级选区粘贴时 `deleteFragment` 对单个 Block Entry 直接返回 `null`，原块未被替换 | 块级路径手动 `atom.remove` 删除选中块，再 `insertBlocksAt` 按原 index 插入 |
| 8 | `insertBlocksAt` 的顶层块判定依赖 `parent === ""`，但 `rewriteIds` 会保留外部 parent（如 `root`） | 改为「parent 不在本次 `idMap` 内即为顶层块」 |

## 12. 真实浏览器测试（2026-12-13，blocks.html）

测试环境：`http://localhost:8080/blocks.html`（rspack dev server）+ Chrome 106 + CDP，真实鼠标事件与合成剪贴板事件。

### 12.1 测试结果

| 场景 | 结果 |
| --- | --- |
| 粘贴纯文本到块尾 | `"GitHub ｜ DEMO ｜ NOTE ｜ BLOG"` → `"...BLOGXYZ"`，内联插入 ✅ |
| 粘贴 `<h2>标题</h2>` | 块数 15 → 16，新增 heading 块 ✅ |
| 粘贴 `TEXT_BLOCK` 双块 | 块数 16 → 17，结构化插入 ✅ |
| 只读模式粘贴 | 块数不变 ✅ |
| 侧栏复制 | `navigator.clipboard.write` 收到 `text/plain` + `text/html`（`<p>...</p>`）✅ |
| 侧栏剪切 | 内容被移除 ✅ |
| 侧栏上移/下移 | 块索引正确变化 ✅ |
| 侧栏转为文本 | `heading` → `text`，`level` 字段被删除 ✅ |
| 侧栏删除 | 块数减 1，目标块移除 ✅ |

### 12.2 测试中发现并修复的问题

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | **结构化内容被降级为内联文本**：粘贴 `<h2>标题</h2>` 时，`blocks.length === 1` 触发单行内联分支，标题文字被插进当前块，没有创建 heading 块 | `parseClipboardBlocks` 返回 `{ blocks, source }`，`pasteBlocks` 增加 `source` 参数；`asBlock = source !== "plain"` 时跳过内联分支 |
| 2 | **`splitAndInsert` 内部仍会降级**：`isFirstText` 只看 `blocks[0].data.delta`，heading 有 delta 就被内联 | `isFirstText = !asBlock \|\| first.data.type === "text"`，结构化首块保持独立插入 |
| 3 | **非内联时中间块被错误转成 text**：`rest.map(block => block.data.delta ? toTextBlock(block) : block)` 把 heading 转成了 text | 仅在 `isFirstText` 时降级，否则 `rest` 原样保留 |
| 4 | **侧栏复制/剪切拿到空选区**：点击菜单项时浏览器选区已丢失，`editor.selection.get()` 返回 `null` | `NavigatorContext` 增加 `restoreSelection`，`nav-trigger` 在图标 `onMouseDown` 时缓存选区，菜单动作执行前恢复 |
| 5 | **`TextXPlugin` 未注册 `BlockConvert`**：侧栏「转为文本」对 heading 无效，`BlockConvert.get(editor, "text")` 返回 `undefined` | `TextXPlugin` 构造函数注册 `DEFINE_TEXT_TYPE`，新增 `text/types/index.ts` 的 `DEFINE_TEXT_TYPE` 定义 |

### 12.3 新增回归测试

| 文件 | 用例 |
| --- | --- |
| `x-core/test/clipboard/paste.test.ts` | 单块 `TEXT_BLOCK` 保持内联、纯文本仍内联 |
| `x-plugin/test/clipboard/paste.test.ts` | HTML `<h2>` 生成 heading 块、`<blockquote>` 生成 quote 块、纯文本保持内联 |

### 12.4 最终校验

- `x-core`：**18 suites / 84 tests** 通过
- `x-plugin`：**5 suites / 38 tests** 通过
- 两边 `tsc` 通过，ESLint 无告警
