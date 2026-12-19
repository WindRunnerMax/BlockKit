import { PRIORITY_KEY } from "@block-kit/core";
import type { BlockEditor, BlockState } from "@block-kit/x-core";
import type { ReactBlockWrapContext } from "@block-kit/x-react";
import type { ReactNode } from "react";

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

/** Hover 图标配置 */
export type NavigatorIconConfig = {
  /** 图标元素 */
  el: ReactNode;
  /** 图标类名 */
  className?: string;
  /** 弹层位置 */
  position?: "left" | "lt" | "right";
  /** 弹层偏移 */
  popupAlign?: { top: number; left: number };
  /** 是否禁用 */
  disabled?: boolean;
};

/**
 * Navigator 渲染结果
 * - simple: 每个块的 hover 图标 (边栏小图标), 点击在图标右侧展开操作面板; 代码块/表格等块也可通过 menu 追加菜单内容
 * - menu: 该块的面板内容 (菜单项列表), 仅代码块 / 表格等 banner 类型块提供
 * - icon: 兼容旧协议, 等价于 simple
 */
export type NavigatorResult = {
  /** Hover 图标 (simple 类型块) */
  simple?: (context: NavigatorContext) => NavigatorIconConfig | null | undefined;
  /** 面板内容 (仅代码块 / 表格等 menu 类型块) */
  menu?: (context: NavigatorContext) => ReactNode | null | undefined;
  /** 兼容: 等价于 simple */
  icon?: (context: NavigatorContext) => NavigatorIconConfig | null | undefined;
};
