# 按类型实现剪贴板序列化与反序列化

## 1. 现状调研

### 1.1 Core 剪贴板架构

- `packages/core/src/clipboard/index.ts`
  - `onCopy`：按选区拼 `Delta`，交给 `Copy.copy`。
  - `onPaste`：优先读 `application/x-block-kit`（`TEXT_DOC`），失败回退 HTML/文件/纯文本。
- `packages/core/src/clipboard/modules/copy.ts`
  - `serialize(delta)`：以 `EOL` 切行，每个 **op** 派发 `CALLER_TYPE.SERIALIZE`（`SerializeContext = { op, html }`），
    非块级根节点补 `<div data-node="true">`。
- `packages/core/src/clipboard/modules/paste.ts`
  - `deserialize(node)`：**后序**遍历，子树处理完后再对**当前节点**派发 `CALLER_TYPE.DESERIALIZE`（`DeserializeContext = { delta, html, files }`）。
  - 最终对整行 `delta` 派发一次，插件可用 `applyLineMarker` 补行格式。
- `packages/core/src/clipboard/utils/deserialize.ts` 提供 `applyMarker` / `applyLineMarker` / `isMatchHTMLTag` / `isMatchBlockTag`。
- 插件调用顺序：`Plugin.call` 按优先级**升序**执行，默认 `DEFAULT_PRIORITY = 100`
  （`serialize` 内层先包、外层后包；`deserialize` 叶子先于父级）。

### 1.2 已实现的插件

| 插件 | serialize | deserialize | 备注 |
| --- | --- | --- | --- |
| bold | `<strong>` | `strong/b` 或 `font-weight:bold` | 完整 |
| italic | `<em>` | `em` 或 `font-style:italic` | 完整 |
| underline | `<u>` | `u` 或 `text-decoration:underline` | 完整 |
| strike | `<del>` | `s/del` 或 `text-decoration-line:line-through` | 完整 |
| link | 无 | 无（仅 `willApplyPasteDelta` 识别裸 URL） | **缺失** |

### 1.3 缺失（按类型）

- 行级（line mark，落在 `EOL` op）：`heading` / `align` / `line-height` / `indent-level` / `quote` / `list`(bullet, order)
- 叶级（leaf mark）：`link` / `color` / `background` / `font-size`
- Void / Embed：`image` / `divider` / `mention` / `emoji`

### 1.4 关键风险点

1. **行级标记丢失**：`copy.ts` 在“delta 不以 EOL 结尾”的兜底分支里，构造的兜底 `op = { insert: EOL }` 没带行属性，
   且 `lineNode.appendChild(context.html)` 重复 append（先把 `context.html` 塞进 `lineNode` 后又 append 一次，会移动节点）。
   行级插件基于 `op.attributes` 判断时，最后一行格式会丢失 / 结构异常。
   → 需要 core 侧小修：从 `getFragmentText` 之外的路径拿到真实行属性，或让 `serialize` 从 `delta` 里取末行 EOL 属性。
2. **img 需要 void 语义**：`image` 是 `leaf` 且用 `Void` 渲染，粘贴 HTML `<img>` 需构造
   `{ insert:" ", attributes:{ image, src, width, height, scale, status } }` 并保证后接分隔。
3. **序列化 `void` 行**：divider 这类 `insert:" "` 且为行内唯一 leaf 的行，序列化结果需能反序列化回同一结构。
4. **URL / Emoji 等 embed 的 DOM 表示**：`<a>` 是行内包裹文本，`<em-emoji>` 是自定义元素，需要稳定约定。
5. **顺序与容器**：行级插件要生成 `p/div/h1..h6/ul/ol/blockquote` 等容器，且要兼容 `copy.ts` 的“非块级根节点包裹”兜底。
6. **列表嵌套**：从 `ul/ol` 反序列化需要展开为逐行 `delta`，并携带 `list` + `indent-level`（+ `list-start`）。

---

## 2. 实现目标

1. 所有内置插件按类型实现 `serialize` / `deserialize`（对称、可往返）。
2. 同一内容 `Delta → HTML → Delta` 往返保持语义等价（允许规范化）。
3. 跨编辑器粘贴（复制到 Word/外部，再贴回）尽可能保留样式。
4. 新增单测覆盖：单类型往返 + 组合复杂场景。

---

## 3. 统一约定（新增 `shared/utils` 辅助）

新增 `packages/plugin/src/shared/utils/clipboard.ts`（纯工具，供各插件复用）：

- `wrapLineNode(context, element)`：若 `context.html` 是 `DocumentFragment`（行级回调）则创建行容器并 append 子节点，否则包裹已有元素；统一设置 `data-node="true"`。
- `getLineAttributes(op)` / `isLineOp(op)`：判断是否 EOL 及取行属性。
- `readStyle(el, prop)`：兼容 `el.style.x` 与 `getAttribute("style")` 的解析（jsdom 下 `style` 行为差异）。
- `toNumber(n, fallback)`。

### 3.1 HTML 标签映射表

| 类型 | Key | 序列化标签/属性 | 反序列化识别 |
| --- | --- | --- | --- |
| 标题 | `heading`(`h1~h3`) | `<h1>/<h2>/<h3>` | 仅识别 `h1~h3`，**`h4~h6` 丢弃**（保留文本） |
| 对齐 | `align` | `style="text-align:center/right/justify"` | 行节点 `style.textAlign` / `align` 属性 |
| 行高 | `line-height` | `style="line-height:..."` | 行节点 `style.lineHeight` |
| 缩进 | `indent-level` | 嵌套列表用 `<ul>/<ol>` 结构；非列表缩进用 `style="padding-left:(n*25)px"` + `data-indent` | `data-indent` 优先，其次 `padding-left` |
| 引用 | `quote` | `<blockquote data-node>` | `blockquote` |
| 无序列表 | `list=bullet` | **真实嵌套** `<ul><li data-node>...` | `ul > li`（依赖父容器，见 6.2） |
| 有序列表 | `list=order` | **真实嵌套** `<ol data-start><li data-node>` | `ol > li` |
| 链接 | `link` / `link-blank` | `<a href target rel>` | `a[href]` |
| 字体颜色 | `color` | `<span style="color:...">` | `style.color`（非默认色） |
| 背景色 | `background` | `<span style="background-color:...">` | `style.backgroundColor` |
| 字号 | `font-size` | `<span style="font-size:Npx">` | `style.fontSize` |
| 图片 | `image` + `src,width,height,scale,status` | `<img src width height data-scale>` | `img[src]`（`data-scale` 承载 `scale`） |
| 分割线 | `divider` | `<hr data-node>` | `hr` |
| 提及 | `mention` + `name` | `<span data-mention="name">@name</span>` | `[data-mention]` |
| Emoji | `emoji` | **自定义标签** `<em-emoji id="id" data-emoji>` | `em-emoji` / `[data-emoji]` |

> **关于 `scale`**：`scale` 并非 DOM 属性，它是 delta 中的 `attributes.scale`（`naturalHeight/naturalWidth`，见 `image/view/image.tsx:33`），
> 用于保持缩放比例；DOM 仅有 `width`/`height` 像素值。因此序列化输出 `<img src width height>` 三个真实属性，
> 额外用 `data-scale` 携带 `scale`；反序列化从 `src/width/height/data-scale` 还原，`status` 固定为 `SUCCESS`。

> 行级组合（如标题 + 对齐 + 行高 + 缩进共存）需要固定**优先级与嵌套顺序**，见 3.2。

### 3.2 行级容器的组合顺序

`call` 按优先级升序：**先执行 = 内层**。约定外层顺序由内到外：
`indent(内 padding) → align / line-height(同级 style 合并) → heading/quote/list(最外层块标签)`。

- `align` 与 `line-height` 只写 style，不换标签 → 若当前 `html` 已是块级元素则直接设 style，否则创建 `<div data-node>`。
- `heading` 若当前节点已是块级 div，可直接改标签（`document.createElement("h1")` 迁移子节点）；否则新建。
- `quote` 再包一层 `<blockquote>`；`list` 包 `<ul>/<ol>` + `<li>`。

反序列化时：叶子标记由 `applyMarker` 处理；行级标记由**行根节点**分支处理，
通过 `applyLineMarker` 写 EOL。

### 3.3 列表采用真实嵌套，需 core 提供父节点信息

用户确认采用**真实嵌套** `<ul><ol>` 结构。此时 `bullet`/`order` 只存在于父容器 `<ul>`/`<ol>`，
`li` 自身是裸元素——**不自描述**。而 `paste.deserialize` 后序遍历、`DeserializeContext` 只有 `{ delta, html }`。

**已确认方案（最小改动）**：`DeserializeContext` 增加只读 `parent: Node | null`（`paste.ts:69` 递归时传入当前节点作为子节点的父级）。
- `DOMParser` 解析出的 DOM 树本身完整（已验证：`li.parentNode` 为 `UL`/`OL`，深层 `li` 父级为 `LI`），
  故插件需要**祖先链**时自行沿 `html.parentNode` 向上遍历即可，**不额外新增 `ancestors` 字段**。
- 列表插件判定：`html.parentNode` 为 `UL` → `bullet`；为 `OL` → `order` + 读 `ol.start` 作 `list-start`；
  向上数经过的 `UL/OL` 层数即 `indent-level`。

> 列表行天然不连续组合：`ul` → `li` 逐行 `insert(text).insertEOL({list:bullet})`；
> 嵌套 `<ul>` 子列表则 `li` 内文本后接子 `ul`，按层级展开为多行（展开逻辑由列表插件负责）。

---

## 4. 按类型的实现清单

### 4.1 叶级 mark

- **link**：`serialize` 见 `link` 属性 → 包 `<a href title target rel>`；`deserialize` `a[href]` → `applyMarker({link, link-blank})`。
  注意 `deserialize` 时 link 内文本会被 `getTextContent` 处理，需保证文本不被额外换行。
- **color / background / font-size**：统一用 `<span style>` 包裹（优先级高于 bold 等外层，避免嵌套错乱），
  反序列化读 `style` 写对应 key；`font-size` 用 `Facade.digitize` 还原为数字字符串。

### 4.2 行级 mark

- **heading**、**align**、**line-height**、**indent**、**quote**、**list**：按 3.2 实现。
- `indent` 依赖 `offset`（默认 25），序列化写 `data-indent` + `padding-left`，反序列化优先 `data-indent`。

### 4.3 Void / Embed

- **divider**：`serialize` 输出 `<hr>`；`deserialize` `hr` → `delta.insert(" ", { divider })`。
- **image**：`serialize` 输出 `<img src width height data-scale>`；`deserialize` 读 `img` 的
  `src/width/height/data-scale` 构造 op（`scale` 从 `data-scale` 还原），`status` 固定 `SUCCESS`，避免把复制出去的图片又置为 loading。
- **mention**：用 `<span data-mention="name">@name</span>`，反序列化读 `data-mention` 还原。
- **emoji**：输出**自定义标签** `<em-emoji id="id" data-emoji>`，反序列化识别 `em-emoji` / `[data-emoji]` 取 `id`。

---

## 5. 单测设计

目录：`packages/plugin/test/clipboard/`（沿用现有 jest + jsdom，`CorePlugin.editor` 注入方式）。

### 5.1 测试工具

`test/clipboard/utils.ts`：

- `createEditor(delta, schemaKeys, plugins)`：构造 `Editor`，注册多插件。
- `roundTrip(editor, delta)`：`editor.clipboard.copyModule.serialize(delta)` → `serializeHTML` → `DOMParser` →
  `editor.clipboard.pasteModule.deserialize` → 返回 Delta，断言属性等价。
- `normalize(delta)`：稳定排序 attributes 的 key，便于对比。

### 5.1.1 core 侧单测维护

改动 `copy.ts` / `paste.ts` / `DeserializeContext` 后，同步维护 `packages/core/test/clipboard/`：
- 现有 5 个测试（`bold`/`heading`/`quote`/`image`/`block`）必须保持通过。
- 新增：末行无 EOL 时行格式不丢失（`<h1>Hello</h1>`）、重复 append 回归；
  `paste.deserialize` 对 `parent` 赋值正确（子节点拿到的 `parent` 指向解析后的父元素）。

### 5.2 单类型用例（每类型 2~3 个）

| 文件 | 用例 |
| --- | --- |
| `bold.test.ts` / `italic` / `underline` / `strike` | 基本往返 + 组合文本 + 反序列化裸标签 |
| `link.test.ts` | 往返、`target=_blank`、粘贴外部 `<a>` |
| `color.test.ts` | `color` / `background` / `font-size` 往返与组合 |
| `heading.test.ts` | h1/h2/h3 往返、外部 `<h2>` 粘贴、`h4~h6` 丢弃（保留文本） |
| `align.test.ts` | 三种对齐、外部 `style="text-align"` 粘贴 |
| `line-height.test.ts` | 往返 + style 解析 |
| `indent.test.ts` | `data-indent` / `padding-left` 两种来源 + 嵌套列表缩进层级 |
| `quote.test.ts` | 往返、外部 `<blockquote>` 粘贴 |
| `list.test.ts` | 无序/有序往返、外部 `<ul>/<ol>` 粘贴、嵌套子列表、`list-start` |
| `image.test.ts` | `<img>` 往返（含 `data-scale`）、外部 `img` 属性补全 |
| `divider.test.ts` | `<hr>` 往返 |
| `mention.test.ts` / `emoji.test.ts` | mention `data-*` 往返、emoji `<em-emoji>` 往返 |

### 5.3 组合复杂用例（重点）

`compose.test.ts` 场景：

1. **多行混合**：标题行 + 正文（粗体+斜体+下划线嵌套）+ 引用行 + 无序列表（含缩进层级）+ 有序列表 + 分割线 + 图片行。断言往返语义一致（按行比对文本 + 行属性 + 叶属性）。
2. **行级 + 叶级交叉**：居中对齐的 h2 行 + 行高 + 缩进，行内同时有 link + color 文本，断言 `EOL` 与文本 op 属性都保留。
3. **外部 HTML 粘贴**：模拟 Word/网页 HTML（`<h1 style="text-align:center">` + `<ul><li><strong>x</strong></li></ul>` + `<blockquote><a href>` + `<img>`），断言 `deserialize` 产出结构化 Delta。
4. **复制→粘贴闭环**：`serialize` → `PASTE` 前 hook（`applyDelta` 前的 `willApplyPasteDelta`）链路，验证 link 裸 URL 与结构化 link 不冲突。

断言策略：行数 / 每行纯文本 / 行属性子集 / 每个 op 的属性子集（允许额外样式属性但必须包含期望键值）。

---

## 6. Core 需同步的改动

1. `copy.ts` `serialize` 末行兜底分支（已有 bug，已探查确认）：
   - 现状：delta 不以 EOL 结尾时，兜底 `op = { insert: EOL }` **不带末行 `attributes`**，导致行级格式丢失
     （探查：`<h1>Hello</h1>` 实际输出 `<div data-node="true">Hello</div>`）。
   - 修复：兜底 `op` 保持 `{ insert: EOL }`（空 EOL），并移除 `lineNode.appendChild(context.html)` 的重复 append 逻辑。
2. `paste.ts` 的 `deserialize`：`DeserializeContext` **增加只读 `parent: Node | null`**（递归时传入当前节点作为子节点父级）。
   祖先链由插件沿 `html.parentNode` 自行向上查，不加 `ancestors` 字段。
   > 已确认：列表采用真实嵌套 `<ul>/<ol>`，故必须能拿到父容器；`DOMParser` 树完整，`parent` + 向上遍历即可满足。
3. `plugin/index.ts` 的 `Plugin.call`：原实现 `fn(context)` 丢失 `this`，改为 `fn.call(plugin, context)`。
   列表/缩进等插件在 `serialize`/`deserialize` 中需要访问 `this.offset`、`this.editor` 等实例状态，
   否则会抛 `Cannot read properties of undefined`（被 `call` 的 try/catch 吞掉，表现为“插件静默失效”）。
4. `core/index.ts` 导出 `getFragmentText` / `getTextContent` / `serializeHTML`，便于测试复用。

### 6.2 行内片段 vs 整行（最终方案：结构自解释，无标记）

> 需求：行内选区（无整行 EOL）复制/粘贴不应多出回车；整行/多行应正常断行。
> 不使用 `data-root` 等标记，靠 DOM 结构本身区分。

- **序列化侧（`copy.ts`）**：
  - 带尾 EOL 的整行 → `normalizeLineNode` 包标准 `<p>`（或行级插件产出的块级元素）。
  - 无尾 EOL 的残留内容（行内选区）→ **兜底分支直接输出内联内容，不包 `<p>`**（如 `<strong>1</strong>2`）。
- **反序列化侧（`paste.ts`）**：
  - 只在**根层**（`parent === null`）判定是否为行内片段：顶层有效节点中**不含任何块级元素**即为行内片段 → 整体不补 EOL。
  - 非根层的块级节点：子树未以 EOL 结尾则补空 EOL（整行/多行正常断行）。
  - 块级表 `BLOCK_TAG_NAME` 已补全常见块级标签。
- **纯文本提取**：`getTextContent` 对块级标签也补换行，保证复制纯文本按行分隔。
- 影响：core 既有测试中单行无尾 EOL 现输出内联（测试已补尾 EOL 以代表整行）。

### 6.3 列表真实嵌套的实现要点

- **序列化（单行）**：`bullet`/`order` 插件在各行 EOL op 上输出带 `data-list` / `data-indent-level` / `data-list-start` 的行节点。
- **合并（WILL_SET_CLIPBOARD）**：列表插件在 `willSetToClipboard` 中调用 `mergeListLines`，
  按 `data-indent-level` 组装真实嵌套的 `<ul>/<ol>` 与 `<li>`；有序列表透传 `<ol start>`。
  同一层级的多行各自新建 `<li>`，更深层级嵌套到上一级 `<li>` 内。
  合并时展开内层行包装 `div[data-node]`，避免 `<li>` 内出现多余 div。
- **合并类型注册（WeakMap 懒注册，通用化命名）**：
  - shared 中维护 `const MERGE_TAGS = new WeakMap<object, MergeTagMap>()`，以 **Editor 实例为 key**（多实例隔离、销毁可回收），
    `MergeTagMap = Record<string, string>`（合并类型 → 容器标签）。
  - **懒注册**：列表插件构造时调用 `registerMergeTag(editor, type, tag)`（bullet→`ul`、order→`ol`），
    仅首次为该 editor 创建映射，后续复用。
  - `willSetToClipboard` 调用 `getMergeTags(editor)`（O(1) 查 WeakMap）取映射，传给 `mergeListLines(root, typeTags)`；
    **不再每次遍历插件列表**。
  - 命名通用化（非 list 专用）：`registerMergeTag` / `getMergeTags` / `MergeTagMap`，
    用户其它“需合并行”的场景也可注册复用。
  - `mergeListLines` 一次扫描按每行 `data-list` 查表：表内类型建对应 `ul/ol` 合并，表外类型原样保留。
    -> 只注册 bullet 时 order 行不合并；只注册 order 时 bullet 行不合并；都注册时各管各类型。
  - **幂等短路**：若顶层已无待合并的 `data-list` 行（已被第一个插件合并），直接返回，避免两插件重复合并；
    栈元素带 `type`，同层级类型切换时重新开列表。
  - **对外暴露**：`index.ts` 仅导出 `getMergeTags`、`registerMergeTag` 及类型 `MergeTagMap`，供用户自定义插件注册行合并。
- **反序列化**：列表插件在 `ul`/`ol` 容器节点上整体解析（不依赖后序累积的子节点 delta，避免行错乱），
  通过 `deserializeList` 依据 `<li>` 及其嵌套子列表展开为逐行 delta：
  - 行文本由 `parseInline` 复用 `pasteModule.deserialize` 解析（保留粗体/链接等叶级标记）；
  - 行属性写入 `list` / `indent-level` / `list-start`（`list-start` 由 `<ol start>` + 序号计算）。

### 6.1 末行行属性的获取方式（已定：兜底补空 EOL）

- 已确认：无尾 EOL 时兜底**补一个空 EOL**（`{ insert: EOL }`，不带属性），不传末行属性、不推断。
- 理由：行属性只存在于 EOL op 上；无尾 EOL 的 delta 本就无处存放行属性，补空 EOL 对非法 delta 自洽，
  对合法 delta（总会带尾 EOL）无影响。
- 因此只需移除重复 `appendChild`，兜底 `op` 保持 `{ insert: EOL }` 即可。

---

## 7. 已确认决策（原开放问题）

1. 行级容器 → **单元素合并**：heading 决定标签，align/line-height/indent 写成同一元素 style，quote/list 再对外包裹。
2. 外部 `<h4~h6>` → **丢弃**标题标记，仅保留文本。
3. 列表嵌套 → **真实嵌套 `<ul>/<ol>`**，反序列化按父容器展开为逐行 delta + 缩进层级。
4. Emoji → **自定义标签** `<em-emoji id data-emoji>`。
5. 图片 → 输出 `src` + `width`/`height`，`scale` 用 **`data-scale`** 承载（`scale` 非 DOM 属性，是 delta 属性）。
6. core `DeserializeContext` → 增加 `parent: Node | null`，插件需要祖先时自行 `html.parentNode` 向上查，不加 `ancestors`。
7. 可改 core 的 `copy.ts` 兜底 bug（末行格式丢失 + 重复 append），并同步修复/补充 core 单测。
8. 普通行不包私有 div → `copy.ts` 统一输出标准 `<p>`；普通块级行尾由 core `paste.deserialize` 内建块级表统一补 EOL（**不加段落插件**）。
9. core 块级表 `BLOCK_TAG_NAME` 补全常见块级标签（含 div/p/h1-6/ul/ol/li/table 系列/pre/blockquote 等）。
10. 行内片段 vs 整行：不用标记，靠结构区分——序列化无尾 EOL 输出内联、整行包 `<p>`；反序列化根层不含块级即行内片段不补 EOL，非根层块级补 EOL。

---

## 8. 执行顺序

1. 新增 `shared/utils/clipboard.ts` 公共工具 + 测试工具。
2. 叶级：bold 系已存，补 link / color / background / font-size。
3. 行级：heading / align / line-height / indent / quote / list（含 core 兜底小修）。
4. Void：divider / image / mention / emoji。
5. 单类型单测 → 组合单测 → `pnpm --filter @block-kit/plugin test` 全量回归。
6. 把实现结论与偏差同步回写本 plan。

---

## 9. 实施结果（已完成）

### 9.1 改动清单

**core**

- `clipboard/types/index.ts`：`DeserializeContext` 增加 `parent: Node | null`。
- `clipboard/modules/paste.ts`：`deserialize(current, parent)` 递归传递父节点；块级节点子树未产生行尾时兜底补空 EOL。
- `clipboard/modules/copy.ts`：带尾 EOL 的整行输出标准 `<p>`；无尾 EOL 的行内片段直接输出内联内容；移除末行兜底重复 `appendChild`。
- `clipboard/utils/deserialize.ts`：补全 `BLOCK_TAG_NAME` 常见块级标签。
- `clipboard/utils/serialize.ts`：`getTextContent` 对块级标签也补换行。
- `plugin/index.ts`：`Plugin.call` 改用 `fn.call(plugin, context)` 修复 `this` 丢失。
- `src/global.d.ts`：补充 `Window.MSStream` 声明。
- `index.ts`：导出 `getFragmentText` / `getTextContent` / `serializeHTML`。

**plugin**

- 新增 `shared/utils/clipboard.ts`：`createLineNode` / `ensureLineNode` / `replaceLineTag` / `getStyleValue` /
  `getDataAttr` / `setDataAttr` / `isLineContainer` / `countListLevel` / `mergeListLines` / `deserializeList` 等。
- 叶级：`link` / `font-color` / `background` / `font-size`。
- 行级：`heading`（h4~h6 丢弃）/ `align` / `line-height` / `indent` / `quote` / `bullet-list` / `order-list`。
- Void：`divider` / `image`（`data-scale`）/ `mention` / `emoji`（`em-emoji`）。
- 行级插件序列化优先级：indent(199) < align(200) < line-height(201) < heading(220) < quote(230) < bullet(240) < order(241)。
- 不新增段落插件（普通行由 core `copy.ts` 统一输出 `<p>`、`paste.ts` 统一补 EOL）。
- `index.ts` 仅对外暴露 `getMergeTags` / `registerMergeTag` / `MergeTagMap`（行合并注册），其余剪贴板工具内部使用。

### 9.2 列表合并性能结论（jsdom 实测，2000 项）

- `mergeListLines` 为 **O(N) 单次扫描**（栈维护层级），非 N²、非多遍整树遍历。
- 合并类型注册用 WeakMap 懒注册，`getMergeTags` 为 O(1)，无每次遍历插件列表开销。
- 实测：连续 2000 项 merge ≈ 140ms；两段 ≈ 120ms；交替 bullet/order（极端）≈ 220ms。
- 关键结论：jsdom 原生 DOM 基准（create+append 2000 li）仅 16ms，merge 剩余耗时主要为 jsdom 模拟 DOM 的固定开销
  （createElement / getAttribute / appendChild / 节点 detach），**真实浏览器原生实现会快一个数量级**。
- 已做的低风险优化：`appendContent` 用 `firstChild` 循环（免 `Array.from`）、`li`/`ul`/`ol` 去掉冗余 `NODE_KEY`、
  末尾清空用 `while(firstChild) removeChild`（jsdom 下比 `replaceChildren` 便宜）。收益有限，算法层面已到下限。

### 9.3 测试

- `plugin/test/clipboard/`：`utils.ts`（往返/序列化/反序列化工具）+ `leaf` / `line` / `void` / `compose` / `inline` 五个测试文件，28 个用例。
- `inline.test.ts`：行内选区不包块级、往返无回车、整行保留 `<p>`+EOL、多行保留换行。
- `core/test/clipboard/core.test.ts`：末行不重复 append、`parent` 传递、普通块级补 EOL、行内片段往返无回车、`getFragmentText`。
- core 既有 `bold` / `image` / `block` 测试已同步更新期望（普通行 `<p>`、块级补 EOL）。
- 结果：core 177 通过；plugin 52 通过；两端 `tsc` 无错误。

### 9.4 测试目标说明

- 内部复制粘贴走 `TEXT_DOC`（delta JSON）不经过 HTML，无往返问题。
- HTML 序列化/反序列化的目标是**跨富文本互导**：正向输出标准可识别 HTML，反向吃入外部 HTML。
- 但按要求**同时保留内部往返测试**，覆盖标准可表达属性（heading/align/quote/list/叶级样式/图片/分割线/mention/emoji）。
