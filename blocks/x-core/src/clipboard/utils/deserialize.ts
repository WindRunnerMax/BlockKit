import { getId } from "@block-kit/utils";
import type { Block } from "@block-kit/x-json";

import type { BlockEditor } from "../../editor";
import { CALLER_TYPE } from "../../plugin/types";
import type { DeserializeContext } from "../types";
import { isMatchBlockTag } from "./dom";

/** 默认文本块类型 */
const TEXT_TYPE = "text";

/**
 * 创建文本块
 * @param text 文本内容
 */
export const createTextBlock = (text: string): Block => ({
  id: getId(20),
  version: 1,
  data: {
    parent: "",
    type: TEXT_TYPE,
    delta: text ? [{ insert: text }] : [],
    children: [],
  },
});

/**
 * 将 HTML 字符串反序列化为 Block 集合
 * @param editor 编辑器实例
 * @param html HTML 字符串
 */
export const deserializeHTML = (editor: BlockEditor, html: string): Block[] => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  return deserializeNode(editor, doc.body);
};

/**
 * 将纯文本反序列化为 Block 集合
 * @param text 纯文本内容
 */
export const deserializePlainText = (text: string): Block[] => {
  return text.split("\n").map(line => createTextBlock(line));
};

/**
 * 反序列化节点集合
 * @param editor 编辑器实例
 * @param parent 父节点
 */
const deserializeNode = (editor: BlockEditor, parent: Node): Block[] => {
  const blocks: Block[] = [];
  const children = Array.from(parent.childNodes).filter(isMeaningfulNode);
  for (const child of children) {
    // 行内节点直接作为文本块
    if (!isMatchBlockTag(child)) {
      const context: DeserializeContext = { html: child, parent, blocks };
      editor.plugin.call(CALLER_TYPE.DESERIALIZE, context);
      if (!context.blocks.length) {
        context.blocks.push(createTextBlock(child.textContent || ""));
      }
      blocks.push(...context.blocks);
      continue;
    }
    const context: DeserializeContext = { html: child, parent, blocks: [] };
    editor.plugin.call(CALLER_TYPE.DESERIALIZE, context);
    if (!context.blocks.length) {
      // 无插件接管时降级为文本块, 并递归处理子块
      const nested = deserializeNested(editor, child);
      context.blocks.push(...nested);
    }
    blocks.push(...context.blocks);
  }
  return blocks;
};

/**
 * 递归处理无插件接管时的子块结构
 * @param editor 编辑器实例
 * @param node 块级节点
 */
const deserializeNested = (editor: BlockEditor, node: Node): Block[] => {
  const hasBlockChild = Array.from(node.childNodes).some(isMatchBlockTag);
  if (hasBlockChild) {
    return deserializeNode(editor, node);
  }
  return [createTextBlock(node.textContent || "")];
};

/**
 * 判断节点是否为有效内容
 * @param node 节点
 */
const isMeaningfulNode = (node: Node): boolean => {
  if (node.nodeType === Node.TEXT_NODE) {
    return !!(node.textContent || "").trim();
  }
  return node.nodeType === Node.ELEMENT_NODE;
};
