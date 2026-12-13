import { PRIORITY_KEY } from "@block-kit/core";
import type { BlockEditor, BlockState } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";

export const NAVIGATOR_KEY = "navigator" as const;
export const NAV_PRIORITY_KEY = `${PRIORITY_KEY}renderNavigator`;

/** Navigator 配置 */
export type NavigatorOptions = {
  /** 自定义插件集合 */
  plugins?: NavigatorPlugin[];
  /** 是否启用默认菜单插件, 默认 true */
  enableDefault?: boolean;
  /** 悬浮图标延迟 ms */
  hoverDelay?: number;
  /** 弹层相对图标偏移 */
  popupAlign?: { top: number; left: number };
};

/** Navigator 上下文 */
export type NavigatorContext = {
  /** 块包装上下文 */
  block: ReactBlockWrapContext;
  /** 当前块状态 */
  state: BlockState;
  /** 编辑器实例 */
  editor: BlockEditor;
  /** 关闭弹层 */
  closePopup: () => void;
  /** 恢复打开菜单时缓存的选区 */
  restoreSelection: () => void;
};

/** Navigator 插件 */
export type NavigatorPlugin = {
  [NAV_PRIORITY_KEY]?: number;
  renderNavigator: () => NavigatorResult;
};

/** 图标配置 */
export type NavigatorIconConfig = {
  /** 图标元素 */
  el: React.ReactNode;
  /** 图标类名 */
  className?: string;
  /** 弹层位置 */
  position?: "left" | "lt";
  /** 弹层偏移 */
  popupAlign?: { top: number; left: number };
  /** 是否禁用 */
  disabled?: boolean;
};

/** Navigator 渲染结果 */
export type NavigatorResult = {
  /** 图标 */
  icon?: (context: NavigatorContext) => NavigatorIconConfig | null | undefined;
  /** 简易图标 */
  simple?: (context: NavigatorContext) => React.ReactNode | null;
  /** 菜单 */
  menu?: (context: NavigatorContext) => React.ReactNode | null;
};
