import type { BlockEditor, BlockState } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { BlockDataField, BlockModule } from "@block-kit/x-json";

import { BlockConvert } from "../../shared/modules/block-convert";

/** 文本块类型 */
const TEXT_TYPE = "text";

/**
 * 删除指定块, 并将选区落到相邻块
 * @param editor 编辑器实例
 * @param state 目标块
 */
export const deleteBlock = (editor: BlockEditor, state: BlockState) => {
  const parent = state.parent;
  if (!parent) return void 0;
  const prev = state.prev();
  const next = state.next();
  const change = editor.perform.atom.remove(parent.id, state.index);
  editor.state.apply([change], { autoCaret: false });
  const target = prev || next;
  if (!target) return void 0;
  const offset = prev ? Math.max(target.length, 0) : 0;
  const range = new Range([Entry.create(target.id, POINT_TYPE.TEXT, offset, 0)]);
  editor.selection.set(range, true);
  return void 0;
};

/**
 * 上移指定块
 * @param editor 编辑器实例
 * @param state 目标块
 */
export const moveBlockUp = (editor: BlockEditor, state: BlockState) => {
  const parent = state.parent;
  if (!parent || state.index <= 0) return false;
  moveBlock(editor, state, parent.id, state.index - 1);
  return true;
};

/**
 * 下移指定块
 * @param editor 编辑器实例
 * @param state 目标块
 */
export const moveBlockDown = (editor: BlockEditor, state: BlockState) => {
  const parent = state.parent;
  if (!parent || state.index >= parent.children.length - 1) return false;
  moveBlock(editor, state, parent.id, state.index + 1);
  return true;
};

/**
 * 移动块到指定父节点的指定位置
 * - 删除与插入需要分两次 apply, 同批次会被 normalizeBatchOps 相互抵消
 * @param editor 编辑器实例
 * @param state 目标块
 * @param parentId 目标父节点
 * @param index 目标索引
 */
const moveBlock = (editor: BlockEditor, state: BlockState, parentId: string, index: number) => {
  const parent = state.parent;
  if (!parent) return void 0;
  const removeChange = editor.perform.atom.remove(parent.id, state.index);
  editor.state.apply([removeChange], { autoCaret: false });
  const insertChange = editor.perform.atom.insert(parentId, index, state.id);
  editor.state.apply(insertChange, { autoCaret: false });
  return void 0;
};

/**
 * 将块转为目标类型
 * @param editor 编辑器实例
 * @param state 目标块
 * @param to 目标块类型
 * @param merge 强制合并的字段值
 */
export const convertBlock = (
  editor: BlockEditor,
  state: BlockState,
  to: keyof BlockModule,
  merge?: Record<string, unknown>
) => {
  if (state.type === to) return false;
  const changes = BlockConvert.transform(editor, state, {
    from: state.type as keyof BlockModule,
    to,
    merge,
  });
  if (!changes) return false;
  editor.state.apply(changes, { autoCaret: false });
  return true;
};

/**
 * 将块转为文本块
 * @param editor 编辑器实例
 * @param state 目标块
 */
export const convertToText = (editor: BlockEditor, state: BlockState) => {
  return convertBlock(editor, state, TEXT_TYPE);
};

/**
 * 在指定块下方插入新块
 * - 新块数据取自 BlockConvert 注册的类型定义
 * @param editor 编辑器实例
 * @param state 目标块
 * @param type 新块类型
 */
export const insertBelow = (editor: BlockEditor, state: BlockState, type: keyof BlockModule) => {
  const parent = state.parent;
  const def = BlockConvert.get(editor, type);
  if (!parent || !def) return false;
  const data = {
    ...def,
    parent: "",
    children: [],
    delta: [],
  } as unknown as Omit<BlockDataField, "parent">;
  const create = editor.perform.atom.create(data);
  const insert = editor.perform.atom.insert(parent.id, state.index + 1, create);
  editor.state.apply([create, ...insert], { autoCaret: false });
  return true;
};

/**
 * 判断块是否可以转为目标类型
 * @param state 目标块
 * @param to 目标块类型
 */
export const canConvertTo = (state: BlockState, to: keyof BlockModule): boolean => {
  if (state.type === to) return false;
  return !!BlockConvert.get(state.container.editor, to);
};

/**
 * 判断块是否可以上移
 * @param state 目标块
 */
export const canMoveUp = (state: BlockState): boolean => {
  return !!state.parent && state.index > 0;
};

/**
 * 判断块是否可以下移
 * @param state 目标块
 */
export const canMoveDown = (state: BlockState): boolean => {
  const parent = state.parent;
  return !!parent && state.index < parent.children.length - 1;
};

/**
 * 判断块是否可以转为文本
 * @param state 目标块
 */
export const canConvertToText = (state: BlockState): boolean => {
  if (state.type === TEXT_TYPE) return false;
  return !!BlockConvert.get(state.container.editor, state.type);
};
