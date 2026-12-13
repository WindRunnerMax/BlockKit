import { Delta } from "@block-kit/delta";
import { getId, TSON } from "@block-kit/utils";
import type { Block, BlockDataField } from "@block-kit/x-json";

import type { BlockEditor } from "../../editor";
import { CALLER_TYPE } from "../../plugin/types";
import { Entry } from "../../selection/modules/entry";
import { Range } from "../../selection/modules/range";
import type { RangeEntry } from "../../selection/types";
import { POINT_TYPE } from "../../selection/utils/constant";
import type { BlockState } from "../../state/modules/state";
import type { ApplyChange, BatchApplyChange } from "../../state/types";
import type { PasteContext } from "../types";
import { TEXT_BLOCK } from "../types";
import { deserializeHTML, deserializePlainText } from "../utils/deserialize";

/** 默认文本块类型 */
const TEXT_TYPE = "text";

/** 粘贴内容来源 */
export type PasteSource = "block" | "html" | "plain";

/**
 * 从剪贴板事件中解析 Block 集合
 * - 优先级: TEXT_BLOCK > TEXT_HTML > TEXT_PLAIN
 * @param editor 编辑器实例
 * @param event 剪贴板事件
 */
export const parseClipboardBlocks = (
  editor: BlockEditor,
  event: ClipboardEvent
): { blocks: Block[]; source: PasteSource } => {
  const transfer = event.clipboardData;
  if (!transfer) return { blocks: [], source: "plain" };
  const blockText = transfer.getData(TEXT_BLOCK);
  if (blockText) {
    const blocks = TSON.parse<Block[]>(blockText);
    if (blocks && blocks.length) return { blocks, source: "block" };
  }
  const htmlText = transfer.getData("text/html");
  if (htmlText) {
    const blocks = deserializeHTML(editor, htmlText);
    if (blocks.length) return { blocks, source: "html" };
  }
  const plainText = transfer.getData("text/plain");
  if (plainText) {
    return { blocks: deserializePlainText(plainText), source: "plain" };
  }
  return { blocks: [], source: "plain" };
};

/**
 * 将 Block 集合粘贴到当前选区位置
 * @param editor 编辑器实例
 * @param blocks 待粘贴的 Block 集合
 * @param event 剪贴板事件
 * @param source 粘贴来源, 仅纯文本走单行内联路径
 */
export const pasteBlocks = (
  editor: BlockEditor,
  blocks: Block[],
  event: ClipboardEvent,
  source: PasteSource = "plain"
) => {
  const sel = editor.selection.get();
  if (!sel || !blocks.length) return void 0;
  const context: PasteContext = { blocks, event };
  editor.plugin.call(CALLER_TYPE.WILL_PASTE_DELTAS, context);
  const pasted = context.blocks;
  if (!pasted.length) return void 0;
  // 结构化内容(block/html)始终按块插入, 避免单块被降级为内联文本
  const asBlock = source !== "plain";

  // 块级选区或跨块选区时先删除选中内容
  if (!sel.isCollapsed) {
    const deleted = editor.perform.deleteFragment(sel);
    const next = deleted && deleted.options.selection;
    if (!next) return void 0;
    // deleteFragment 会保留首块内容, 块级选区需要额外清理空壳块
    const anchor = next.at(0);
    if (anchor && Entry.isBlock(anchor)) {
      const state = editor.state.getBlock(anchor.id);
      // 首块无内容且无子节点时, 作为插入锚点直接复用
      if (state && !state.data.delta && !state.children.length) {
        return insertBlocks(editor, state, pasted);
      }
    }
    return applyBlocks(editor, next, pasted, asBlock);
  }
  return applyBlocks(editor, sel, pasted, asBlock);
};

/**
 * 将 Block 集合应用到折叠选区
 * @param editor 编辑器实例
 * @param sel 折叠选区
 * @param blocks 待插入的 Block 集合
 */
const applyBlocks = (editor: BlockEditor, sel: Range, blocks: Block[], asBlock: boolean) => {
  const entry = sel.at(0);
  if (!entry) return void 0;
  // 仅纯文本的单行内容内联插入, 结构化内容始终按块处理
  if (!asBlock && blocks.length === 1 && Entry.isText(entry)) {
    const text = getBlockText(blocks[0]);
    return editor.perform.insertText(sel, text);
  }
  // 块级选区直接替换为块集合
  if (Entry.isBlock(entry)) {
    const state = editor.state.getBlock(entry.id);
    if (!state || !state.parent) return void 0;
    const parentId = state.parent.id;
    const index = state.index;
    // 删除被选中的块, 再以删除位置为锚点插入
    const removeChanges: BatchApplyChange = [];
    for (const node of sel.nodes) {
      const nodeState = editor.state.getBlock(node.id);
      if (!nodeState || !nodeState.parent) continue;
      removeChanges.push(editor.perform.atom.remove(nodeState.parent.id, nodeState.index));
    }
    removeChanges.length && editor.state.apply(removeChanges, { autoCaret: false });
    return insertBlocksAt(editor, parentId, index, blocks);
  }
  return splitAndInsert(editor, entry, blocks, asBlock);
};

/**
 * 拆分当前文本块并插入块集合
 * - 首块保留原块类型, 其余块与尾块降级为文本块
 * @param editor 编辑器实例
 * @param entry 文本选区节点
 * @param blocks 待插入的 Block 集合
 */
const splitAndInsert = (
  editor: BlockEditor,
  entry: RangeEntry,
  blocks: Block[],
  asBlock: boolean
) => {
  if (!Entry.isText(entry)) return void 0;
  const state = editor.state.getBlock(entry.id);
  if (!state || !state.data.delta) return void 0;
  const offset = entry.start + entry.len;
  const tailDelta = new Delta(state.data.delta).slice(offset, state.length);
  // 首块内联的条件: 纯文本来源, 或首块本身是 text 类型
  // 结构化内容(如 heading)需要作为独立块插入, 不能被降级为内联文本
  const first = blocks[0];
  const isFirstText = !asBlock || first.data.type === "text";
  // 首块为容器块(如 table)时无法内联插入, 容器块整体作为独立块插入
  // 此时光标后的内容需要留在原块中, 避免被拆散
  const firstText = isFirstText ? getBlockText(blocks[0]) : "";
  const insertDelta = isFirstText
    ? new Delta()
        .retain(entry.start)
        .delete(state.length - entry.start)
        .insert(firstText)
    : new Delta().retain(entry.start).delete(entry.len);
  const textChange = editor.perform.atom.updateText(state.id, insertDelta);

  // 需要插入的块:
  // - 首块内联时, 其后的块降级为 text 类型(与飞书行为一致)
  // - 首块独立插入时, 所有块保持原类型, 仅容器块原样保留
  const rest = blocks.slice(isFirstText ? 1 : 0);
  const middle = isFirstText
    ? rest.map(block => (block.data.delta ? toTextBlock(block) : block))
    : rest;
  // 顶层块需要脱离原有 parent, 才能挂到当前块的兄弟位置
  for (const block of middle) {
    if (block.data.parent && !rest.some(item => item.id === block.data.parent)) {
      block.data.parent = "";
    }
  }
  // 容器块作为首块时, 尾内容保留在原块中, 无需拆分
  const needTail = isFirstText && tailDelta.ops.length;
  const tail = needTail ? createTextBlockFromDelta(tailDelta) : null;
  const all = tail ? [...middle, tail] : middle;
  const idMap = rewriteIds(all);
  const parentId = state.data.parent;
  const createChanges: BatchApplyChange = [];
  for (const block of all) {
    createChanges.push(buildInsertChange(block, idMap));
  }
  // 只有顶层块需要挂到当前块的兄弟位置, 子块已通过 parent/children 引用归属
  const roots = all.filter(block => !block.data.parent);
  const lastBlock = roots.length ? roots[roots.length - 1] : null;
  const lastId = lastBlock ? lastBlock.id : state.id;
  const targetOffset = lastBlock
    ? getBlockLength(lastBlock)
    : entry.start + firstText.length + (needTail ? 0 : tailDelta.ops.length);
  const nextRange = new Range([Entry.create(lastId, POINT_TYPE.TEXT, targetOffset, 0)]);
  // 分步应用: 文本变更 -> 块创建 -> 逐块插入
  // 合并批次会导致同 id 的 op 被 transform, 从而打乱 children 索引
  editor.state.apply([textChange], { autoCaret: false });
  editor.state.apply(createChanges, { autoCaret: false });
  let anchorId = state.id;
  for (const block of roots) {
    const anchor = editor.state.getBlock(anchorId);
    if (!anchor) break;
    editor.state.apply([editor.perform.atom.insert(parentId, anchor.index + 1, block.id)], {
      autoCaret: false,
    });
    anchorId = block.id;
  }
  editor.selection.set(nextRange, true);
  return void 0;
};

/**
 * 在指定块位置插入块集合
 * @param editor 编辑器实例
 * @param anchor 插入位置的锚点块
 * @param blocks 待插入的 Block 集合
 */
const insertBlocks = (editor: BlockEditor, anchor: BlockState, blocks: Block[]) => {
  const idMap = rewriteIds(blocks);
  const parentId = anchor.parent ? anchor.parent.id : "";
  // 先创建所有块
  const creates: BatchApplyChange = [];
  for (const block of blocks) {
    creates.push(buildInsertChange(block, idMap));
  }
  editor.state.apply(creates, { autoCaret: false });
  // 只有顶层块需要挂到锚点的兄弟位置, 子块已通过 parent/children 引用归属
  const roots = blocks.filter(block => !block.data.parent);
  let anchorId = anchor.id;
  for (const block of roots) {
    const current = editor.state.getBlock(anchorId);
    if (!current) break;
    editor.state.apply([editor.perform.atom.insert(parentId, current.index + 1, block.id)], {
      autoCaret: false,
    });
    anchorId = block.id;
  }
  return void 0;
};

/**
 * 在指定索引位置插入块集合
 * @param editor 编辑器实例
 * @param parentId 父节点 id
 * @param index 起始索引
 * @param blocks 待插入的 Block 集合
 */
const insertBlocksAt = (editor: BlockEditor, parentId: string, index: number, blocks: Block[]) => {
  const idMap = rewriteIds(blocks);
  const creates: BatchApplyChange = [];
  for (const block of blocks) {
    creates.push(buildInsertChange(block, idMap));
  }
  editor.state.apply(creates, { autoCaret: false });
  // 父节点不在本次集合内的块视为顶层块, 需要挂到目标父节点下
  const roots = blocks.filter(block => !block.data.parent || !idMap[block.data.parent]);
  let cursor = index;
  for (const block of roots) {
    editor.state.apply([editor.perform.atom.insert(parentId, cursor++, block.id)], {
      autoCaret: false,
    });
  }
  return void 0;
};

/**
 * 重写块集合的 id 与引用关系
 * @param blocks 待重写的 Block 集合
 */
const rewriteIds = (blocks: Block[]) => {
  const idMap: Record<string, string> = {};
  // 先记录原始 id 顺序, 避免原地修改后无法回溯
  const originIds = blocks.map(block => block.id);
  for (const id of originIds) {
    idMap[id] = getId(20);
  }
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const parent = block.data.parent;
    const children = (block.data.children || []).map(id => idMap[id] || id);
    block.id = idMap[originIds[i]];
    block.data.parent = parent ? idMap[parent] || parent : "";
    block.data.children = children;
  }
  return idMap;
};

/**
 * 构建块创建变更
 * @param block 块数据
 * @param idMap id 映射
 */
const buildInsertChange = (block: Block, idMap: Record<string, string>): ApplyChange => {
  void idMap;
  const data = block.data;
  return {
    id: block.id,
    ops: [{ p: [], oi: { ...data } }],
  };
};

/**
 * 获取块文本内容
 * @param block 块数据
 */
const getBlockText = (block: Block): string => {
  const delta = block.data.delta;
  if (!delta) return "";
  const texts: string[] = [];
  for (const op of delta) {
    if (typeof op.insert === "string") {
      texts.push(op.insert);
    }
  }
  return texts.join("");
};

/**
 * 获取块文本长度
 * @param block 块数据
 */
const getBlockLength = (block: Block): number => {
  return getBlockText(block).length;
};

/**
 * 转换为文本块
 * @param block 块数据
 */
/**
 * 转换为文本块
 * - 保留原 id, 保证父节点的 children 引用能被 rewriteIds 正确重写
 * @param block 块数据
 */
const toTextBlock = (block: Block): Block => {
  const text = getBlockText(block);
  return {
    id: block.id,
    version: 1,
    data: {
      parent: block.data.parent,
      type: TEXT_TYPE,
      delta: text ? [{ insert: text }] : [],
      children: [],
    } as BlockDataField,
  };
};

/**
 * 从 Delta 创建文本块
 * @param delta 文本内容
 */
const createTextBlockFromDelta = (delta: Delta): Block => ({
  id: getId(20),
  version: 1,
  data: {
    parent: "",
    type: TEXT_TYPE,
    delta: delta.ops,
    children: [],
  } as BlockDataField,
});
