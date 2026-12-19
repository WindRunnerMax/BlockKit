import { isNil } from "@block-kit/utils";
import type { O } from "@block-kit/utils/dist/es/types";
import type { ApplyChange, BlockEditor } from "@block-kit/x-core";
import type { BlockState } from "@block-kit/x-core";
import type { BlockModule } from "@block-kit/x-json";

/** 各编辑器实例注册的块类型定义: type -> 字段默认值定义 */
const store = new WeakMap<BlockEditor, O.Map<O.Map<unknown>>>();

/**
 * 块类型转换
 * - 块类型定义(由 z 声明)描述了该类型包含的字段与默认值
 * - 从块 A 转为块 B 时, 对比两份定义的字段差异, 生成增删字段的 ops
 */
export class BlockConvert {
  /**
   * 注册块类型定义
   * @param editor 编辑器实例
   * @param type 块类型 key
   * @param data 字段定义
   */
  public static register(editor: BlockEditor, type: string, data: O.Map<unknown>) {
    const map = store.get(editor) || {};
    store.set(editor, map);
    map[type] = data;
  }

  /**
   * 获取块类型定义
   * @param editor 编辑器实例
   * @param type 块类型 key
   */
  public static get(editor: BlockEditor, type: string) {
    const map = store.get(editor) || {};
    return map[type];
  }

  /**
   * 生成块类型转换的 ops
   * - 对比源与目标定义: 删除目标定义中不存在的字段, 补充源定义中不存在的目标必填字段, 最后合并 merge 指定的字段
   * @param editor 编辑器实例
   * @param basic 源块状态
   * @param payload 转换参数
   */
  public static transform<T extends keyof BlockModule, R extends keyof BlockModule>(
    editor: BlockEditor,
    basic: BlockState,
    payload: { from: T; to: R; merge?: O.Map<unknown> }
  ) {
    const { from, to, merge } = payload;
    const basicRaw = basic.data as unknown as O.Map<unknown>;
    const fromDef = BlockConvert.get(editor, from) as O.Map<unknown>;
    const toDef = BlockConvert.get(editor, to) as O.Map<unknown>;
    if (!fromDef || !toDef) return null;
    const atom = editor.perform.atom;
    const changes: ApplyChange[] = [];
    const fromDefKeysSet = new Set(Object.keys(fromDef));
    const toDefKeysSet = new Set(Object.keys(toDef));
    // 首先更新 block type 字段
    changes.push(atom.updateObjectAttr(basic.id, ["type"], to));
    for (const key of fromDefKeysSet) {
      // 在目标定义中不存在，需要 delete
      if (!toDefKeysSet.has(key)) {
        changes.push(atom.updateObjectAttr(basic.id, [key], void 0));
      }
    }
    for (const key of toDefKeysSet) {
      // 在源定义中不存在, 并且定义值必填的情况下, 需要 insert
      // merge 中显式指定的字段交给后续 merge 处理, 避免默认值与 merge 值产生冲突 op
      if (!fromDefKeysSet.has(key) && !isNil(toDef[key]) && !(merge && key in merge)) {
        changes.push(atom.updateObjectAttr(basic.id, [key], toDef[key]));
      }
    }
    // 强制合并的字段值
    if (merge) {
      for (const key of Object.keys(merge)) {
        const value = merge[key];
        if (value === basicRaw[key]) continue;
        changes.push(atom.updateObjectAttr(basic.id, [key], value));
      }
    }
    return changes;
  }
}
