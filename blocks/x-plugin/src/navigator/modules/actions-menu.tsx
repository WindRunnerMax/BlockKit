import {
  IconApps,
  IconCodeSquare,
  IconCopy,
  IconDelete,
  IconH1,
  IconH2,
  IconH3,
  IconObliqueLine,
  IconOrderedList,
  IconPlus,
  IconQuote,
  IconScissor,
  IconUnorderedList,
} from "@arco-design/web-react/icon";
import type { BlockModule } from "@block-kit/x-json";
import type { ReactNode } from "react";

import { BULLET_KEY } from "../../bullet/types";
import { CODE_KEY } from "../../code/types";
import { HEADING_KEY } from "../../heading/types";
import { ORDERED_KEY } from "../../ordered/types";
import { QUOTE_KEY } from "../../quote/types";
import { insertBlocksAt } from "../../shared/utils/block-create";
import { TABLE_KEY } from "../../table/types";
import { TEXT_KEY } from "../../text/types";
import { NavMenuDivider, NavMenuItem } from "../components/nav-menu";
import type { NavigatorContext, NavigatorPlugin } from "../types";
import { convertBlock, deleteBlock, getConvertibleKeys } from "./actions";

/** 块类型对应的菜单图标与文案 */
const BLOCK_META: Record<string, { icon: ReactNode; text: string }> = {
  [TEXT_KEY]: { icon: <IconObliqueLine />, text: "文本" },
  [HEADING_KEY]: { icon: <IconH1 />, text: "标题" },
  [QUOTE_KEY]: { icon: <IconQuote />, text: "引用块" },
  [BULLET_KEY]: { icon: <IconUnorderedList />, text: "无序列表" },
  [ORDERED_KEY]: { icon: <IconOrderedList />, text: "有序列表" },
  [CODE_KEY]: { icon: <IconCodeSquare />, text: "代码块" },
  [TABLE_KEY]: { icon: <IconApps />, text: "表格" },
};

/** 可插入的块类型顺序 */
const INSERT_TYPES: (keyof BlockModule)[] = [
  TEXT_KEY,
  HEADING_KEY,
  QUOTE_KEY,
  BULLET_KEY,
  ORDERED_KEY,
  CODE_KEY,
  TABLE_KEY,
];

/**
 * 渲染「在下方添加」类型列表
 * - 按插入顺序复用块类型定义, 仅展示已注册的块类型
 * @param context 导航上下文
 */
const renderInsertList = (context: NavigatorContext) => {
  const { editor, state, closePopup } = context;
  const types = INSERT_TYPES.filter(type => !!editor.plugin.map[type]);
  return (
    <>
      {types.map(type => {
        const meta = BLOCK_META[type] || { icon: <IconPlus />, text: String(type) };
        const onInsert = () => {
          const parent = state.parent;
          if (!parent) return void 0;
          insertBlocksAt(editor, parent.id, state.index + 1, [type]);
          closePopup();
        };
        return <NavMenuItem key={type} icon={meta.icon} text={meta.text} onClick={onInsert} />;
      })}
    </>
  );
};

/** signal 转换项: 一个块类型可拆成多个目标 (如 heading 的 h1/h2/h3) */
type SignalItem = {
  /** 目标块类型 */
  type: keyof BlockModule;
  /** 目标块的字段 merge (如 heading 的 level) */
  merge?: Record<string, unknown>;
  /** 图标 */
  icon: ReactNode;
  /** 文案 */
  text: string;
  /** 唯一 key */
  key: string;
};

/** 标题的 signal 项: 按级别拆分为 h1/h2/h3 */
const HEADING_SIGNAL_ITEMS: SignalItem[] = [
  { key: "h1", type: HEADING_KEY, merge: { level: "h1" }, icon: <IconH1 />, text: "标题1" },
  { key: "h2", type: HEADING_KEY, merge: { level: "h2" }, icon: <IconH2 />, text: "标题2" },
  { key: "h3", type: HEADING_KEY, merge: { level: "h3" }, icon: <IconH3 />, text: "标题3" },
];

/**
 * 渲染块转换列表
 * - 仅展示可转换的目标 (由 BlockConvert 对比类型定义得出), 不可用目标直接隐藏
 * - heading 拆分为 h1 / h2 / h3 三个图标项
 * @param context 导航上下文
 */
const renderSignalList = (context: NavigatorContext) => {
  const { editor, state, closePopup } = context;
  const convertible = getConvertibleKeys(state);
  const items: ReactNode[] = [];
  for (const type of convertible) {
    if (type === HEADING_KEY) {
      for (const item of HEADING_SIGNAL_ITEMS) {
        const onConvert = () => {
          convertBlock(editor, state, item.type, item.merge);
          closePopup();
        };
        items.push(
          <div
            key={item.key}
            className="block-kit-x-nav-signal-menu"
            title={item.text}
            onMouseDown={e => e.preventDefault()}
            onClick={onConvert}
          >
            {item.icon}
          </div>
        );
      }
      continue;
    }
    const meta = BLOCK_META[type] || { icon: <IconPlus />, text: String(type) };
    const onConvert = () => {
      convertBlock(editor, state, type);
      closePopup();
    };
    items.push(
      <div
        key={type}
        className="block-kit-x-nav-signal-menu"
        title={meta.text}
        onMouseDown={e => e.preventDefault()}
        onClick={onConvert}
      >
        {meta.icon}
      </div>
    );
  }
  return items;
};

/**
 * 渲染块操作菜单
 * - signal 区: 块类型转换 (图标按钮)
 * - banner 区: 复制 / 剪切 / 删除 / 在下方添加
 * @param context 导航上下文
 */
const renderMenu = (context: NavigatorContext) => {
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

  const signalItems = renderSignalList(context);
  return (
    <div className="block-kit-x-nav-panel-content">
      {signalItems.length > 0 && <div className="block-kit-x-nav-signal-menus">{signalItems}</div>}
      <div className="block-kit-x-nav-banner-menus">
        <NavMenuItem icon={<IconCopy />} text="复制" onClick={onCopy} />
        <NavMenuItem icon={<IconScissor />} text="剪切" onClick={onCut} />
        <NavMenuItem icon={<IconDelete />} text="删除" danger onClick={onDelete} />
        <NavMenuDivider />
        <NavMenuItem
          icon={<IconPlus />}
          text="在下方添加"
          popup={() => renderInsertList(context)}
        />
      </div>
    </div>
  );
};

/**
 * 块操作菜单插件
 * - 为所有块提供操作面板内容 (menu): signal 块类型转换 + banner 操作项
 * - 空行由 NavTrigger 直接展示「在下方添加」类型列表, 不走这里
 * - 只读模式下不渲染菜单
 */
export const BlockActionNavPlugin: NavigatorPlugin = {
  __PRIORITY__renderNavigator: 999,
  renderNavigator: () => ({
    menu: context => {
      if (context.editor.state.isReadonly()) return null;
      return renderMenu(context);
    },
  }),
};
