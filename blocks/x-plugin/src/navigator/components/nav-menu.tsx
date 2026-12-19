import "../styles/nav-menu.scss";

import { IconRight } from "@arco-design/web-react/icon";
import { cs } from "@block-kit/utils";
import type { BlockEditor } from "@block-kit/x-core";
import type { FC, ReactElement, ReactNode } from "react";
import { useMemo, useState } from "react";

import { Trigger } from "../../shared/component/trigger";
import { getAncestorStates } from "../../shared/utils/block-create";
import type { NavigatorContext } from "../types";
import type { NavPluginCache } from "../utils/schedule";

/**
 * 菜单项: 图标 + 文案
 * - 不可用项不渲染 (隐藏), 由调用方过滤
 * - popup 为带右箭头的二级入口: hover 该项时在该项左侧展开独立侧栏面板 (不与一级面板嵌套)
 */
export const NavMenuItem: FC<{
  icon?: ReactNode;
  text: string;
  danger?: boolean;
  /** 二级面板内容: 传入后渲染为带箭头的二级菜单入口, 在左侧独立展开 */
  popup?: () => ReactNode;
  onClick?: () => void;
}> = props => {
  const [alignLeft, setAlignLeft] = useState(0);
  const Item = (
    <div
      className={cs(
        "block-kit-x-nav-menu",
        props.danger && "block-kit-x-nav-menu-danger",
        props.popup && "block-kit-x-nav-menu-more"
      )}
      onMouseDown={e => e.preventDefault()}
      onMouseEnter={e => {
        // 二级面板在左侧展开; 若超出视口左边缘则贴边显示
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const width = 240;
        setAlignLeft(rect.left - width - 8 < 8 ? 8 + width - rect.left : -8);
      }}
      onClick={() => props.onClick && props.onClick()}
    >
      <span className="block-kit-x-nav-menu-icon">{props.icon}</span>
      <span className="block-kit-x-nav-menu-name">{props.text}</span>
      {props.popup && (
        <span className="block-kit-x-nav-menu-suffix">
          <IconRight />
        </span>
      )}
    </div>
  );
  if (!props.popup) return Item;
  return (
    <Trigger
      popup={() => (
        <div className="block-kit-x-nav-menus" onMouseDown={e => e.preventDefault()}>
          {props.popup && props.popup()}
        </div>
      )}
      position="left"
      popupAlign={{ top: 0, left: alignLeft }}
    >
      {Item as ReactElement}
    </Trigger>
  );
};

/**
 * 菜单分割线
 */
export const NavMenuDivider: FC = () => <div className="block-kit-x-nav-divider" />;

/**
 * 一级侧栏菜单: 外层 Trigger 的 popup 内容
 * - 面板外壳 (卡片) + 分割线上方 simple 图标区 + 分割线下方 menu 区
 */
export const NavMenu: FC<{
  closePopup: () => void;
  editor: BlockEditor;
  navPlugins: NavPluginCache;
  navContext: NavigatorContext;
  children: ReactElement;
}> = props => {
  // 面板容器只算一次祖先链, 供 simple / menu 所有插件共用 (面板展开时才执行)
  const panelContext = useMemo(
    () => ({ ...props.navContext, ancestors: getAncestorStates(props.navContext.state) }),
    [props.navContext]
  );

  // 分割线上方图标区: 取首个返回非空配置的 simple 插件 (空行时 simple 返回 null, 由 menu 统一输出)
  const signalEl = useMemo(() => {
    for (const func of props.navPlugins.simples) {
      const res = func(panelContext);
      if (res) return res.el;
    }
    return null;
  }, [panelContext, props.navPlugins.simples]);

  // 分割线下方操作区: 收集 menu 插件渲染的内容 (非空行为操作行, 空行为完整插入面板)
  const MenuList = useMemo(() => {
    const els: ReactNode[] = [];
    for (const func of props.navPlugins.menus) {
      const el = func(panelContext);
      el && els.push(el);
    }
    return els;
  }, [panelContext, props.navPlugins.menus]);

  const hasSignal = !!signalEl;
  const hasBanner = MenuList.length > 0;

  // 没有面板内容时不渲染弹层, 避免空面板
  if (!hasSignal && !hasBanner) {
    return props.children;
  }

  return (
    <Trigger
      uncontrolled
      popup={() => (
        <div className="block-kit-x-nav-menus" onMouseDown={e => e.preventDefault()}>
          {hasSignal && (
            <div
              className={cs(
                "block-kit-x-nav-signal-menus",
                !hasBanner && "block-kit-x-nav-signal-menus-no-banner"
              )}
            >
              {signalEl}
            </div>
          )}
          {hasBanner && MenuList}
        </div>
      )}
      position="left"
      popupAlign={{ top: 0, left: -8 }}
      duration={300}
    >
      {props.children}
    </Trigger>
  );
};
