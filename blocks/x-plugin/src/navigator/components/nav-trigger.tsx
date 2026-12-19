import "../styles/nav-trigger.scss";

import { cs, isHTMLElement, isUndef } from "@block-kit/utils";
import { useMemoFn } from "@block-kit/utils/dist/es/hooks";
import type { BlockEditor } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";
import type { FC, ReactElement, ReactNode } from "react";
import { useMemo, useRef, useState } from "react";

import { Trigger } from "../../shared/component/trigger";
import { useTriggerContext } from "../../shared/hooks/use-trigger";
import { BlockConvert } from "../../shared/modules/block-convert";
import { insertBlocksAt } from "../../shared/utils/block-create";
import type { NavigatorContext, NavigatorOptions, NavigatorPlugin } from "../types";
import { getNavigatorPlugins } from "../utils/schedule";
import { NavMenu } from "./nav-menu";

/** 空行「在下方添加」的类型顺序 */
const INSERT_TYPES = ["text", "heading", "quote", "bullet", "ordered", "code", "table"];
/** 插入列表的默认文案 */
const INSERT_TEXT: Record<string, string> = {
  text: "文本",
  heading: "标题",
  quote: "引用块",
  bullet: "无序列表",
  ordered: "有序列表",
  code: "代码块",
  table: "表格",
};

/**
 * 判断块是否为空行
 * - 没有子块, 且文本长度为 0
 */
const isEmptyLine = (state: ReactBlockWrapContext["state"]): boolean => {
  // 没有子块且文本长度为 0: 空列表项 (bullet/ordered 空项) 同样视为空行, 与 text 空块一致
  return state.children.length === 0 && state.length <= 0;
};

/**
 * Navigator 包装组件 (复用 shared Trigger 侧栏)
 * - hover 块 → 展示块类型图标 (simple / icon 插件提供)
 * - 点击图标 → 选中整块, 由外层 Trigger 在图标左侧展开侧栏面板
 * - 非空行: 面板内容由菜单插件渲染 (signal + banner 操作项)
 * - 空行: 面板内容为「在下方添加」类型列表 (复用 BlockConvert 注册的类型定义)
 * - 只读模式: 不包装, 直接渲染原始内容
 */
export const NavTrigger: FC<{
  editor: BlockEditor;
  context: ReactBlockWrapContext;
  plugins: NavigatorPlugin[];
  options: NavigatorOptions;
}> = props => {
  const trigger = useTriggerContext();
  const [iconVisible, setIconVisible] = useState(false);
  const [menuPopupVisible, setMenuPopupVisible] = useState(false);
  const cachedSelection = useRef<Range | null>(null);

  const plugins = useMemo(() => {
    return getNavigatorPlugins(props.editor, props.plugins);
  }, [props.editor, props.plugins]);

  const closePopup = useMemoFn(() => {
    setMenuPopupVisible(false);
    setIconVisible(false);
  });

  const navContext = useMemo(() => {
    const context = props.context;
    const editor = context.state.container.editor;
    // 点击菜单时浏览器选区会丢失, 打开菜单时缓存选区, 动作执行前恢复
    const restoreSelection = () => {
      if (cachedSelection.current) {
        editor.selection.set(cachedSelection.current, true);
      }
    };
    const ctx: NavigatorContext = {
      block: context,
      state: context.state,
      editor: editor,
      closePopup,
      restoreSelection,
    };
    return ctx;
  }, [props.context, closePopup]);

  const isEmpty = isEmptyLine(props.context.state);

  // hover 图标: 优先 icon (兼容), 其次 simple (块类型插件 / EmptyLineNavPlugin)
  const icon = useMemo(() => {
    for (const func of plugins.icons) {
      const res = func(navContext);
      if (!isUndef(res)) return res;
    }
    return null;
  }, [plugins, navContext]);

  const simple = useMemo(() => {
    if (icon) return null;
    for (const func of plugins.simples) {
      const res = func(navContext);
      if (!isUndef(res)) return res;
    }
    return null;
  }, [icon, plugins, navContext]);

  /** 空行「在下方添加」类型列表 (复用 BlockConvert 注册的块类型定义) */
  const InsertList = useMemo(() => {
    const types = INSERT_TYPES.filter(type => !!BlockConvert.get(props.editor, type));
    return (
      <div className="block-kit-x-nav-menus" onMouseDown={e => e.preventDefault()}>
        {types.map(type => (
          <div
            key={type}
            className="block-kit-x-nav-menu"
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              const state = props.context.state;
              const parent = state.parent;
              if (!parent) return void 0;
              insertBlocksAt(props.editor, parent.id, state.index + 1, [type as never]);
              closePopup();
            }}
          >
            <span className="block-kit-x-nav-menu-name">{INSERT_TEXT[type] || type}</span>
          </div>
        ))}
      </div>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.editor]);

  // 只读模式下不包装, 避免暴露操作入口
  if (props.editor.state.isReadonly()) {
    return props.children as ReactElement;
  }

  // 图标与简易图标都为空时, 直接渲染原始内容
  if (!icon && !simple) {
    return props.children as ReactElement;
  }

  const onNavRef = (ref: HTMLElement | null) => {
    if (!ref) return;
    const firstChild = ref.children[0];
    if (!isHTMLElement(firstChild)) return;
    firstChild.onmouseenter = e => trigger.current.onMouseEnter(e);
    firstChild.onmouseleave = e => trigger.current.onMouseLeave(e);
  };

  const iconEl: ReactNode = icon ? icon.el : simple;
  const iconClassName = icon ? icon.className : void 0;
  const disabled = icon ? icon.disabled : false;

  const IconDom = (
    <div
      className={cs(
        "block-kit-x-nav-icon",
        iconClassName,
        disabled && "block-kit-x-nav-icon-disabled"
      )}
      onMouseDown={e => {
        e.preventDefault();
        // 打开菜单前缓存当前选区, 供菜单动作使用
        cachedSelection.current = props.editor.selection.get();
      }}
      onClick={() => {
        // 点击图标选中整块, 与 DocEditor 的 onSelect 行为一致
        const range = new Range([Entry.create(props.context.state.id, POINT_TYPE.BLOCK)]);
        props.editor.selection.set(range, true);
      }}
    >
      {iconEl}
    </div>
  );

  // 空行: 面板内容为「在下方添加」类型列表; 非空行: 菜单插件渲染面板
  const MenuIcon = isEmpty ? (
    <Trigger
      uncontrolled
      popup={() => InsertList}
      duration={300}
      position="left"
      popupAlign={{ top: 0, left: -8 }}
    >
      {IconDom}
    </Trigger>
  ) : (
    <NavMenu
      closePopup={closePopup}
      editor={props.editor}
      navPlugins={plugins}
      navContext={navContext}
    >
      {IconDom}
    </NavMenu>
  );

  return (
    <Trigger
      uncontrolled
      popupVisible={iconVisible}
      setPopupVisible={setIconVisible}
      onContextRef={trigger}
      popup={() => MenuIcon}
      position={icon ? icon.position : void 0}
      popupAlign={icon?.popupAlign || props.options.popupAlign || { top: 0, left: -5 }}
      duration={props.options.hoverDelay ?? 300}
    >
      <div
        ref={onNavRef}
        className={cs("block-kit-x-nav", menuPopupVisible && iconVisible && "block-kit-x-active")}
        data-nav-menu
      >
        {props.children}
      </div>
    </Trigger>
  );
};
