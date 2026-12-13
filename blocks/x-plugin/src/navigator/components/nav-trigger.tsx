import "../styles/nav-trigger.scss";

import { cs, isHTMLElement, isUndef } from "@block-kit/utils";
import { useMemoFn } from "@block-kit/utils/dist/es/hooks";
import type { BlockEditor } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";
import type { FC, ReactElement } from "react";
import { useMemo, useRef, useState } from "react";

import { Trigger } from "../../shared/component/trigger";
import { useTriggerContext } from "../../shared/hooks/use-trigger";
import type { NavigatorContext, NavigatorOptions, NavigatorPlugin } from "../types";
import { getNavigatorPlugins } from "../utils/schedule";
import { NavMenu } from "./nav-menu";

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

  const iconEl = icon ? icon.el : simple;
  const iconClassName = icon ? icon.className : void 0;
  const disabled = icon ? icon.disabled : false;

  const MenuIcon = (
    <NavMenu
      popupVisible={menuPopupVisible}
      setPopupVisible={setMenuPopupVisible}
      closePopup={closePopup}
      editor={props.editor}
      navPlugins={plugins}
      navContext={navContext}
    >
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
          closePopup();
        }}
      >
        {iconEl}
      </div>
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
