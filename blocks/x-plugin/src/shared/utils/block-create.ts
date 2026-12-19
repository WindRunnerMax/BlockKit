import { getId } from "@block-kit/utils";
import type { ApplyChange, BlockEditor, BlockState } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { BlockDataField, BlockModule } from "@block-kit/x-json";

import { CODE_KEY } from "../../code/types";
import { QUOTE_KEY } from "../../quote/types";
import { TABLE_CELL_KEY, TABLE_KEY } from "../../table/types";
import { BlockConvert } from "../modules/block-convert";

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
 * 按 parent 层级向上遍历, 收集块的祖先链 (不含自身)
 * - 从直接父节点开始直到根节点, 通过 parent 引用读取
 * - 带 visited 防护异常数据造成的环
 * @param state 当前块状态
 */
export const getAncestorStates = (state: BlockState): BlockState[] => {
  const ancestors: BlockState[] = [];
  const visited = new Set<string>();
  let current = state.parent;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    ancestors.push(current);
    current = current.parent;
  }
  return ancestors;
};

/**
 * 块类型插入限制: 禁止插入到某些祖先块之下
 * - 代码块不能插入到引用块内
 * - 表格不能插入到引用块 / 表格 / 表格单元格内
 */
const INSERT_FORBIDDEN_ANCESTORS: Partial<Record<keyof BlockModule, string[]>> = {
  [CODE_KEY]: [QUOTE_KEY],
  [TABLE_KEY]: [QUOTE_KEY, TABLE_KEY, TABLE_CELL_KEY],
};

/**
 * 校验新块能否插入到指定父块下
 * - 表格仅允许插入在根节点下
 * - 表格单元格内不允许插入其他块
 * - 根据祖先链判断块类型是否被禁止插入到该层级 (如引用块内不能插代码块/表格, 表格内不能插表格)
 * @param editor 编辑器实例
 * @param parentId 目标父块 id
 * @param type 新块类型
 * @param ancestors 祖先链 (不含自身); 不传时从 parentId 现场遍历
 */
export const canInsertTo = (
  editor: BlockEditor,
  parentId: string,
  type: keyof BlockModule,
  ancestors?: BlockState[]
): boolean => {
  const parent = editor.state.getBlock(parentId);
  if (!parent) return false;
  if (parent.type === TABLE_CELL_KEY) return false;
  if (type === TABLE_KEY && parentId !== editor.state.rootId) return false;
  // 用祖先链判断嵌套约束: 让操作位置知道自己嵌套在哪些块下
  // 不传 ancestors 时, 从父节点自身开始纳入链 (父节点可能就是禁止的容器, 如 quote)
  const chain = ancestors || [parent, ...getAncestorStates(parent)];
  const forbidden = INSERT_FORBIDDEN_ANCESTORS[type];
  if (forbidden && chain.some(ancestor => forbidden.includes(ancestor.type))) return false;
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
  types: (keyof BlockModule)[],
  merge?: Record<string, unknown>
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
    const data = { ...createBlockData(def, id, parentId), ...(merge || {}) };
    const create: ApplyChange = { id, ops: [{ p: [], oi: data }] };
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

/**
 * 按块类型定义 (z) 生成转换 ops
 * - 对比源与目标定义: 删除目标定义没有的字段, 补充目标定义的默认字段, 最后写入 merge
 * @param context Navigator 上下文
 * @param to 目标块类型
 * @param merge 强制写入的字段 (如 heading 的 level)
 */
export const createConvertChanges = (
  context: { editor: BlockEditor; state: BlockState },
  to: keyof BlockModule,
  merge?: Record<string, unknown>
): ApplyChange[] | null => {
  return BlockConvert.transform(context.editor, context.state, {
    from: context.state.type as keyof BlockModule,
    to,
    merge,
  });
};

/**
 * 将当前块整体包进一个新的引用容器
 * - 在原位置创建引用块, 并把当前块移动为它的子块
 * - 插入与移动会先后改变同一父节点的 children 下标, 因此分两步应用, 保证移动时读取到插入后的下标
 * @param context Navigator 上下文
 */
export const wrapIntoQuote = (context: {
  editor: BlockEditor;
  state: BlockState;
}): ApplyChange[] | null => {
  const { editor, state } = context;
  const parent = state.parent;
  if (!parent) return null;
  const atom = editor.perform.atom;
  const quote = atom.create({ type: QUOTE_KEY, children: [] } as unknown as Omit<
    BlockDataField,
    "parent"
  >);
  const insert = atom.insert(parent.id, state.index, quote);
  editor.state.apply([quote, ...insert], { autoCaret: false });
  return atom.move(state.id, quote.id, 0);
};
