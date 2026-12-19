import { BlockEditor } from "@block-kit/x-core";
import type { BlockModule } from "@block-kit/x-json";
import { render } from "@testing-library/react";
import { act } from "@testing-library/react";
import type { ReactElement } from "react";

import type { BlockXPlugin } from "../../src/plugin";

/**
 * 基础块类型, 测试中按需通过 BlockModule 扩展
 */
type TestBlockType = keyof BlockModule;

/**
 * 构造测试用块数据
 * @param type 块类型
 * @param text 文本内容, 为空时不带 delta 字段
 * @param extra 额外字段
 */
export const block = (
  type: TestBlockType,
  text?: string,
  extra: Record<string, unknown> = {}
) => {
  const data: Record<string, unknown> = { type, parent: "", children: [] };
  if (text !== undefined) {
    data.delta = text ? [{ insert: text }] : [];
  }
  return { ...data, ...extra };
};

/**
 * 构造测试编辑器
 * @param blocks 初始块数据 (id -> 块数据)
 * @param plugins 需要注册的插件
 */
export const createEditor = (
  blocks: Record<string, ReturnType<typeof block>> & { root: ReturnType<typeof block> },
  plugins: BlockXPlugin[] = []
) => {
  // root 块的 id 固定为 root, 其余块 id 取自 key
  const initial: Record<string, { id: string; version: number; data: Record<string, unknown> }> = {
    root: { id: "root", version: 1, data: blocks.root },
  };
  for (const [id, data] of Object.entries(blocks)) {
    if (id === "root") continue;
    initial[id] = { id, version: 1, data };
  }
  const editor = new BlockEditor({ initial: initial as never });
  if (plugins.length) editor.plugin.register(plugins as never);
  return editor;
};

/**
 * 渲染组件并返回容器
 * @param element React 元素
 */
export const renderView = (element: ReactElement) => {
  const result = render(element);
  return result.container as HTMLElement;
};

/**
 * 等待异步状态更新完成
 * - 选区 / 内容变更后视图通过事件与微任务更新, 断言前需要刷新
 */
export const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};
