import type { BlockEditor, BlockState } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { BlockDataField, BlockModule } from "@block-kit/x-json";

import { BlockConvert } from "../../shared/modules/block-convert";
import { canInsertTo, getAncestorStates } from "../../shared/utils/block-create";

/**
 * 判断块是否为空块
 * - 没有子块, 且文本长度为 0 (空 delta 视为空块)
 * @param state 目标块
 */
export const isEmptyBlock = (state: BlockState): boolean => {
  return state.children.length === 0 && state.length <= 0;
};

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
 * 校验新块能否插入到指定父块下
 * - 表格仅允许插入在根节点下
 * - 表格单元格内不允许插入其他块
 * @param editor 编辑器实例
 * @param parentId 目标父块 id
 * @param type 新块类型
 */
/**
 * 按类型定义构造新块的数据
 * @param def BlockConvert 注册的类型定义
 */
const createBlockData = (def: Record<string, unknown>) => {
  return {
    ...def,
    parent: "",
    children: [],
    delta: [],
  } as unknown as Omit<BlockDataField, "parent">;
};

/**
 * 创建新块并插入到父节点的指定位置
 * @param editor 编辑器实例
 * @param parentId 目标父块 id
 * @param index 插入位置索引
 * @param type 新块类型
 */
const createAndInsert = (
  editor: BlockEditor,
  parentId: string,
  index: number,
  type: keyof BlockModule
) => {
  const def = BlockConvert.get(editor, type);
  if (!def) return false;
  const create = editor.perform.atom.create(createBlockData(def));
  const insert = editor.perform.atom.insert(parentId, index, create);
  const select = new Range([Entry.create(create.id, POINT_TYPE.TEXT, 0, 0)]);
  editor.state.apply([create, ...insert], { autoCaret: false, selection: select });
  return true;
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
  if (!parent || !BlockConvert.get(editor, type)) return false;
  if (!canInsertTo(editor, parent.id, type, getAncestorStates(state))) return false;
  return createAndInsert(editor, parent.id, state.index + 1, type);
};

/**
 * 在文档根节点的指定位置插入新块
 * - 用于「在下方添加」: 从空行选择块类型时, 新块插入到根节点中空行的位置之后
 * @param editor 编辑器实例
 * @param index 根节点下的插入索引
 * @param type 新块类型
 */
export const insertAtRoot = (editor: BlockEditor, index: number, type: keyof BlockModule) => {
  const root = editor.state.getRootBlock();
  const safeIndex = Math.max(0, Math.min(index, root.children.length));
  return createAndInsert(editor, root.id, safeIndex, type);
};

/**
 * 校验块类型是否可用于在下方添加
 * @param state 目标块
 * @param type 新块类型
 */
export const canInsertBlock = (state: BlockState, type: keyof BlockModule): boolean => {
  const editor = state.container.editor;
  const parent = state.parent;
  if (!parent || !BlockConvert.get(editor, type)) return false;
  return canInsertTo(editor, parent.id, type, getAncestorStates(state));
};
