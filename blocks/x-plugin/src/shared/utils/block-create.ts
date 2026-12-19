import { getId } from "@block-kit/utils";
import type { ApplyChange, BlockEditor, BlockState } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { BlockDataField, BlockModule } from "@block-kit/x-json";

import { BlockConvert } from "../../shared/modules/block-convert";
import { TABLE_CELL_KEY, TABLE_KEY } from "../../table/types";

/**
 * 按类型定义构造新块的完整数据
 * - 容器字段(children / delta / size / config)取自类型定义默认值, 保证表格等块结构完整
 * @param def BlockConvert 注册的类型定义
 * @param id 新块 id
 * @param parentId 父块 id
 */
const createBlockData = (
  def: Record<string, unknown>,
  id: string,
  parentId: string
): BlockDataField & { id: string } => {
  return {
    ...def,
    id,
    parent: parentId,
    children: [],
    delta: [],
  } as unknown as BlockDataField & { id: string };
};

/**
 * 校验新块能否插入到指定父块下
 * - 表格仅允许插入在根节点下
 * - 表格单元格内不允许插入其他块
 * @param editor 编辑器实例
 * @param parentId 目标父块 id
 * @param type 新块类型
 */
export const canInsertTo = (
  editor: BlockEditor,
  parentId: string,
  type: keyof BlockModule
): boolean => {
  const parent = editor.state.getBlock(parentId);
  if (!parent) return false;
  if (parent.type === TABLE_CELL_KEY) return false;
  if (type === TABLE_KEY && parentId !== editor.state.rootId) return false;
  return true;
};

/**
 * 在指定父块的指定位置插入一个或多个新块
 * - 新块 id 预先生成, 插入后将光标落到首个新块开头
 * - 忽略缺失类型定义或不允许插入到该父块的类型
 * @param editor 编辑器实例
 * @param parentId 目标父块 id
 * @param index 插入位置索引
 * @param types 新块类型列表
 */
export const insertBlocksAt = (
  editor: BlockEditor,
  parentId: string,
  index: number,
  types: (keyof BlockModule)[]
): boolean => {
  const parent = editor.state.getBlock(parentId);
  if (!parent) return false;
  const atom = editor.perform.atom;
  let cursor = Math.max(0, Math.min(index, parent.children.length));
  const changes: ApplyChange[] = [];
  const createdIds: string[] = [];
  for (const type of types) {
    const def = BlockConvert.get(editor, type);
    if (!def || !canInsertTo(editor, parentId, type)) continue;
    const id = getId(20);
    const create: ApplyChange = { id, ops: [{ p: [], oi: createBlockData(def, id, parentId) }] };
    const insert = atom.insert(parentId, cursor++, id);
    changes.push(create, ...insert);
    createdIds.push(id);
  }
  if (!changes.length) return false;
  const range = new Range([Entry.create(createdIds[0], POINT_TYPE.TEXT, 0, 0)]);
  editor.state.apply(changes, { autoCaret: false, selection: range });
  return true;
};

/**
 * 判断块是否为空块 (没有子块, 且文本长度为 0)
 * @param state 目标块
 */
export const isEmptyBlock = (state: BlockState): boolean => {
  return state.children.length === 0 && state.length <= 0;
};
