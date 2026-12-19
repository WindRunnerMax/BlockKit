import "../styles/nav-trigger.scss";

import { cs, isUndef } from "@block-kit/utils";
import { useMemoFn } from "@block-kit/utils/dist/es/hooks";
import type { BlockEditor } from "@block-kit/x-core";
import { Entry, POINT_TYPE, Range } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";
import type { FC, ReactElement, ReactNode } from "react";
import { useMemo, useRef, useState } from "react";

import { Trigger } from "../../shared/component/trigger";
import { useTriggerContext } from "../../shared/hooks/use-trigger";
import type { NavigatorContext, NavigatorOptions, NavigatorPlugin } from "../types";
import { getNavigatorPlugins } from "../utils/schedule";
import { NavMenu } from "./nav-menu";

/**
 * Navigator 包装组件 (复用 shared Trigger 侧栏)
 * - hover 块 → 展示块类型图标 (icon 插件提供)
 * - hover 图标 → 在图标左侧展开侧栏面板 (分割线上方为转换图标, 下方为操作行)
 * - 面板内容全部由插件按当前块状态渲染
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
  const cachedSelection = useRef<Range | null>(null);

  const plugins = useMemo(() => {
    return getNavigatorPlugins(props.editor, props.plugins);
  }, [props.editor, props.plugins]);

  const closePopup = useMemoFn(() => {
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
      convert: plugins.convert,
      // 面板容器 NavMenu 会用真实祖先链覆盖此默认值; 图标渲染阶段无需遍历
      ancestors: [],
    };
    return ctx;
  }, [props.context, closePopup, plugins.convert]);

  // hover 小图标: 块类型插件 / EmptyLineNavPlugin 提供的 icon (取首个返回非空配置)
  const icon = useMemo(() => {
    for (const func of plugins.icons) {
      const res = func(navContext);
      if (!isUndef(res)) return res;
    }
    return null;
  }, [plugins, navContext]);

  // 兼容回退: 未提供 icon 时, 用第一个 simple 的 el 作为 hover 图标 (不再参与面板第一层)
  const simpleFallback = useMemo(() => {
    if (icon) return null;
    for (const func of plugins.simples) {
      const res = func(navContext);
      if (!isUndef(res) && res) return res.el;
    }
    return null;
  }, [icon, plugins, navContext]);

  // 只读模式下不包装, 避免暴露操作入口
  if (props.editor.state.isReadonly()) {
    return props.children as ReactElement;
  }

  // 图标与回退都为空时, 直接渲染原始内容
  if (!icon && !simpleFallback) {
    return props.children as ReactElement;
  }

  const iconEl: ReactNode = icon ? icon.el : simpleFallback;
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
        // 点击图标选中整块
        const range = new Range([Entry.create(props.context.state.id, POINT_TYPE.BLOCK)]);
        props.editor.selection.set(range, true);
      }}
    >
      {iconEl}
    </div>
  );

  const MenuIcon = (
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
        className={cs("block-kit-x-nav", iconVisible && "block-kit-x-nav-icon-visible")}
        data-nav-menu
        // 监听绑在容器上: 块内容会因类型转换等操作被替换, 绑定在子元素上会丢失监听
        onMouseEnter={e => trigger.current.onMouseEnter(e)}
        onMouseLeave={e => trigger.current.onMouseLeave(e)}
      >
        {props.children}
      </div>
    </Trigger>
  );
};
