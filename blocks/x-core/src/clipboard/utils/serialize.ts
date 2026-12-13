import { EOL } from "@block-kit/delta";
import type { Block } from "@block-kit/x-json";

import type { BlockEditor } from "../../editor";
import { CALLER_TYPE } from "../../plugin/types";
import type { SerializeContext } from "../types";
import { isMatchBlockTag } from "./dom";

/**
 * 获取块文本内容
 * @param block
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
  return texts.join("").replace(new RegExp(`${EOL}$`), "");
};

/**
 * 将 Block 集合序列化为 DOM 片段
 * - 以树序遍历, 根节点为 parent 为空的块
 * @param editor 编辑器实例
 * @param blocks Block 集合
 */
export const serializeBlocks = (editor: BlockEditor, blocks: Block[]): DocumentFragment => {
  const root = document.createDocumentFragment();
  const map: Record<string, Block> = {};
  for (const block of blocks) {
    map[block.id] = block;
  }
  const roots = blocks.filter(block => !block.data.parent || !map[block.data.parent]);
  for (const block of roots) {
    const node = serializeBlock(editor, block, map);
    node && root.appendChild(node);
  }
  return root;
};

/**
 * 序列化单个块
 * @param editor 编辑器实例
 * @param block 块数据
 * @param map 块索引
 */
const serializeBlock = (
  editor: BlockEditor,
  block: Block,
  map: Record<string, Block>
): Node | null => {
  const state = editor.state.getBlock(block.id);
  const children = (block.data.children || []).map(id => map[id]).filter(Boolean) as Block[];
  if (!state) {
    // 状态不存在时降级为纯文本块
    const paragraph = document.createElement("p");
    paragraph.appendChild(document.createTextNode(getBlockText(block)));
    return paragraph;
  }
  const context: SerializeContext = { state, html: document.createDocumentFragment() };
  editor.plugin.call(CALLER_TYPE.SERIALIZE, context);
  const node = context.html;
  // 插件未接管时输出默认容器
  if (!node.childNodes.length) {
    const isText = !!block.data.delta;
    const el = document.createElement(isText ? "p" : "div");
    isText && el.appendChild(document.createTextNode(getBlockText(block)));
    node.appendChild(el);
  }
  // 容器块的子块递归渲染
  if (children.length) {
    const container = isMatchBlockTag(node)
      ? node
      : Array.from(node.childNodes).find(isMatchBlockTag) || node;
    for (const child of children) {
      const childNode = serializeBlock(editor, child, map);
      childNode && container.appendChild(childNode);
    }
  }
  return node;
};
