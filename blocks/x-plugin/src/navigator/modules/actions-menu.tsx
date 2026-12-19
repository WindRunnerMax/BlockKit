import {
  IconApps,
  IconCodeSquare,
  IconCopy,
  IconDelete,
  IconPlus,
  IconScissor,
} from "@arco-design/web-react/icon";
import type { BlockState } from "@block-kit/x-core";
import type { BlockModule } from "@block-kit/x-json";
import type { ReactNode } from "react";

import { CODE_KEY } from "../../code/types";
import { BlockConvert } from "../../shared/modules/block-convert";
import { canInsertTo, createConvertChanges, insertBlocksAt } from "../../shared/utils/block-create";
import { TABLE_KEY } from "../../table/types";
import { TEXT_KEY } from "../../text/types";
import { NavMenuDivider, NavMenuItem } from "../components/nav-menu";
import type {
  NavigatorContext,
  NavigatorConvertItem,
  NavigatorIconConfig,
  NavigatorPlugin,
} from "../types";
import { deleteBlock, isEmptyBlock } from "./actions";

/**
 * 不提供转换的结构类块: 代码块 / 表格
 * - 这两类块只渲染分割线下方的操作行, 不渲染转换图标
 */
const MENU_TYPES: (keyof BlockModule)[] = [CODE_KEY, TABLE_KEY];

/** 结构类块条目 (空行面板 / 在下方添加 的插入列表项) */
const MENU_ITEMS: Record<string, { icon: ReactNode; text: string }> = {
  [CODE_KEY]: { icon: <IconCodeSquare />, text: "代码块" },
  [TABLE_KEY]: { icon: <IconApps />, text: "表格" },
};

/**
 * 判断当前块是否属于结构类块 (menu 类型: 代码块 / 表格)
 * @param state 目标块
 */
const isMenuType = (state: BlockState): boolean => {
  return MENU_TYPES.includes(state.type as keyof BlockModule);
};

/**
 * 执行块转换
 * - 优先使用转换项自带的 transform; 未实现时按块类型定义 (z) 对比字段生成 ops, 并写入 merge
 * @param context 导航上下文
 * @param item 转换项
 */
const applyConvert = (context: NavigatorContext, item: NavigatorConvertItem) => {
  const changes =
    (item.transform && item.transform(context)) ||
    createConvertChanges(context, item.to, item.merge);
  if (!changes || !changes.length) return void 0;
  context.editor.state.apply(changes, { autoCaret: false });
  context.closePopup();
};

/**
 * 渲染分割线上方的转换图标组
 * - 由源块类型插件通过 convert 预定义 (A 块可转为哪些块及怎么转); 未定义则不渲染
 * - 结构类块 (代码块 / 表格) 不渲染转换图标
 * @param context 导航上下文
 * @param getConvert 获取当前块的转换项
 */
const renderConvertIcons = (context: NavigatorContext): ReactNode[] => {
  if (isMenuType(context.state)) return [];
  const items = context.convert(context);
  if (!items) return [];
  return items.map(item => (
    <div
      key={item.key}
      className="block-kit-x-nav-signal-menu"
      title={item.text}
      onMouseDown={e => e.preventDefault()}
      onClick={() => applyConvert(context, item)}
    >
      {item.icon}
    </div>
  ));
};

/**
 * 构造「新空行」的 state 视图, 用于「在下方添加」直接复用一级面板
 * @param state 当前块 (插入位置参照)
 */
const createNextEmptyState = (state: BlockState): BlockState => {
  return {
    ...state,
    type: TEXT_KEY,
    data: { type: TEXT_KEY, delta: [] },
    children: [],
    length: 0,
  } as unknown as BlockState;
};

/**
 * 渲染分割线下方的操作行
 * - 非空块 (文本类 / 结构块): 复制 / 剪切 / 删除 / 在下方添加
 * - 空行 (一级面板 / 在下方添加 二级面板): 结构块插入列表 (代码块 / 表格)
 * @param context 导航上下文
 * @param getConvert 获取当前块的转换项
 * @param mode empty 当前块即空行; below 以当前块为参照在下方插入
 */
const renderMenuRows = (context: NavigatorContext): ReactNode => {
  const { editor, state, closePopup, restoreSelection } = context;
  const onCopy = () => {
    restoreSelection();
    editor.clipboard.copy();
    closePopup();
  };
  const onCut = () => {
    restoreSelection();
    editor.clipboard.cut();
    closePopup();
  };
  const onDelete = () => {
    deleteBlock(editor, state);
    closePopup();
  };

  /** 在当前块下方插入新块 */
  const insertBelow = (type: keyof BlockModule, merge?: Record<string, unknown>) => {
    const parent = state.parent;
    if (!parent) return void 0;
    insertBlocksAt(editor, parent.id, state.index + 1, [type], merge);
    closePopup();
  };

  // 非空块: 剪贴板操作行
  if (!isEmptyBlock(state)) {
    return (
      <div className="block-kit-x-nav-banner-menus">
        <NavMenuItem icon={<IconCopy />} text="复制" onClick={onCopy} />
        <NavMenuItem icon={<IconScissor />} text="剪切" onClick={onCut} />
        <NavMenuItem icon={<IconDelete />} text="删除" onClick={onDelete} />
        <NavMenuDivider />
        <NavMenuItem
          icon={<IconPlus />}
          text="在下方添加"
          popup={() => renderPanelContent({ ...context, state: createNextEmptyState(state) })}
        />
      </div>
    );
  }

  // 空行: 结构块插入列表
  // 祖先链由面板容器 (NavMenu) 计算一次并放入 context, simple / menu 共用
  const parent = state.parent;
  const types = MENU_TYPES.filter(
    type =>
      !!BlockConvert.get(editor, type) &&
      !!parent &&
      canInsertTo(editor, parent.id, type, context.ancestors)
  );
  // 没有任何可插入类型时返回 null, 让面板容器知道下方无内容 (不渲染分割线)
  if (!types.length) return null;
  return (
    <div className="block-kit-x-nav-banner-menus">
      {types.map(type => {
        const meta = MENU_ITEMS[type];
        return (
          <NavMenuItem
            key={type}
            icon={meta.icon}
            text={meta.text}
            onClick={() => insertBelow(type)}
          />
        );
      })}
    </div>
  );
};

/**
 * 渲染一级空行面板内容: 转换图标组 (分割线上方) + 结构块插入列表 (分割线下方)
 * - 空行面板与「在下方添加」二级面板复用同一个渲染
 * @param context 导航上下文
 * @param getConvert 获取当前块的转换项
 * @param mode empty 当前块即空行; below 以当前块为参照在下方插入
 */
const renderPanelContent = (context: NavigatorContext): ReactNode => {
  const icons = renderConvertIcons(context);
  return (
    <>
      {icons.length > 0 && <div className="block-kit-x-nav-signal-menus">{icons}</div>}
      {renderMenuRows(context)}
    </>
  );
};

/**
 * 块操作菜单插件
 * - simple: 分割线上方的转换图标组, 由源块类型插件的 convert 预定义; 结构块不渲染
 * - menu:   分割线下方的操作行; 非空块为复制 / 剪切 / 删除 / 在下方添加, 空行为结构块插入列表
 * - 只读模式下不渲染
 */
export const BlockActionNavPlugin: NavigatorPlugin = {
  __PRIORITY__renderNavigator: 999,
  renderNavigator: () => ({
    simple: context => {
      if (context.editor.state.isReadonly()) return null;
      const items = renderConvertIcons(context);
      if (!items.length) return null;
      // 图标组是并列元素, 用带 key 的 Fragment 包裹, 避免作为单个子节点时缺少 key
      const config: NavigatorIconConfig = { el: <>{items}</> };
      return config;
    },
    menu: context => {
      if (context.editor.state.isReadonly()) return null;
      return renderMenuRows(context);
    },
  }),
};
