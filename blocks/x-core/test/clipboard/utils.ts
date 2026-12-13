import type { Blocks } from "@block-kit/x-json";

import type { BlockEditor } from "../../src/editor";
import { BlockEditor as Editor } from "../../src/editor";

/**
 * 创建测试用 Block 集合
 */
export const getBlocks = (): Blocks => ({
  root: {
    id: "root",
    version: 1,
    data: { type: "ROOT", children: ["block1", "block2"], parent: "" },
  },
  block1: {
    id: "block1",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "Hello" }], parent: "root" },
  },
  block2: {
    id: "block2",
    version: 1,
    data: { type: "text", children: [], delta: [{ insert: "World" }], parent: "root" },
  },
});

/**
 * 创建测试编辑器实例
 */
export const createEditor = (): BlockEditor => {
  return new Editor({ initial: getBlocks() });
};

/**
 * 获取编辑器内所有顶层块
 * @param editor 编辑器实例
 */
export const getRootChildren = (editor: BlockEditor) => {
  const root = editor.state.getRootBlock();
  return root.children.map(child => ({
    type: child.type,
    text: getText(child.data.delta),
  }));
};

/**
 * 获取 Delta 纯文本
 * @param delta 文本内容
 */
export const getText = (delta?: Array<{ insert?: unknown }>): string => {
  if (!delta) return "";
  return delta
    .filter(op => typeof op.insert === "string")
    .map(op => op.insert as string)
    .join("");
};

/**
 * 创建模拟的剪贴板事件
 * - jsdom 未实现 DataTransfer/ClipboardEvent, 这里提供最小实现
 * @param data 剪贴板数据
 */
export const createClipboardEvent = (data: Record<string, string>): ClipboardEvent => {
  const store: Record<string, string> = { ...data };
  const clipboardData = {
    types: Object.keys(store),
    getData: (key: string) => store[key] || "",
    setData: (key: string, value: string) => {
      store[key] = value;
    },
  };
  return { clipboardData } as unknown as ClipboardEvent;
};
