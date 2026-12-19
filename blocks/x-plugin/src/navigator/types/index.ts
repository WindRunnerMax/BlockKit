import { PRIORITY_KEY } from "@block-kit/core";
import type { ApplyChange, BlockEditor, BlockState } from "@block-kit/x-core";
import type { BlockModule } from "@block-kit/x-json";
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
  /** 获取当前块的转换项 (由源块类型插件的 convert 预定义) */
  convert: (context: NavigatorContext) => NavigatorConvertItem[] | null;
  /** 当前块的祖先链 (分割线上方 simple / 下方 menu 共用, 由面板容器计算一次) */
  ancestors: BlockState[];
};

/** Navigator 插件 */
export type NavigatorPlugin = {
  [NAV_PRIORITY_KEY]?: number;
  renderNavigator: () => NavigatorResult;
};

/** 图标配置 (hover 小图标 / 面板第一层图标共用) */
export type NavigatorIconConfig = {
  /** 图标元素 */
  el: ReactNode;
  /** 图标类名 */
  className?: string;
  /** 弹层位置 */
  position?: "left" | "lt" | "right";
  /** 弹层偏移 */
  popupAlign?: { top: number; left: number };
  /** 是否禁用 (禁用项隐藏, 不渲染禁用态) */
  disabled?: boolean;
};

/** 块转换项: 由源块类型插件声明 (A 块可以转成哪些块, 以及具体怎么转) */
export type NavigatorConvertItem = {
  /** 唯一标识 (同一目标类型可拆成多项, 如标题的 h1 / h2 / h3) */
  key: string;
  /** 目标块类型 */
  to: keyof BlockModule;
  /** 面板分割线上方的图标 */
  icon: ReactNode;
  /** 图标提示文案 */
  text: string;
  /**
   * 生成转换 ops
   * - 返回 null 表示当前状态下不可转换 (该图标不渲染)
   * - 未实现时默认按块类型定义 (z) 对比字段: 删除目标定义没有的字段, 补充目标定义的默认字段
   */
  transform?: (context: NavigatorContext) => ApplyChange[] | null;
  /** 转换时强制写入的字段 (如 heading 的 level) */
  merge?: Record<string, unknown>;
};

/**
 * Navigator 渲染结果
 * - icon: hover 块时块左侧展示的小图标 (按块类型, 由块类型插件提供; 空行为 +)
 * - simple: 面板分割线上方的一排图标 (文本 / H1 / H2 / H3 / 引用 / 无序 / 有序)
 * - menu: 面板分割线下方的一排操作行 (复制 / 剪切 / 删除 / 在下方添加 / 插入块列表)
 * - convert: 当前块类型可执行的转换项 (渲染为面板分割线上方的图标组); 未定义则不支持转换
 */
export type NavigatorResult = {
  /** Hover 块左侧展示的小图标 */
  icon?: (context: NavigatorContext) => NavigatorIconConfig | null | undefined;
  /** 面板分割线上方的一排图标 */
  simple?: (context: NavigatorContext) => NavigatorIconConfig | null | undefined;
  /** 面板分割线下方的一排操作行 */
  menu?: (context: NavigatorContext) => ReactNode | null | undefined;
  /** 当前块可执行的转换项 (由源块类型插件预定义) */
  convert?: (context: NavigatorContext) => NavigatorConvertItem[] | null | undefined;
};
