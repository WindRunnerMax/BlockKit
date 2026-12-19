import { DEFAULT_PRIORITY as D_P } from "@block-kit/utils";
import type { BlockEditor } from "@block-kit/x-core";

import type {
  NavigatorContext,
  NavigatorConvertItem,
  NavigatorPlugin,
  NavigatorResult,
} from "../types";
import { NAV_PRIORITY_KEY } from "../types";

export type NavPluginCache = {
  /** Hover 块左侧小图标提供者 (取首个返回非空配置的插件) */
  icons: Required<NavigatorResult>["icon"][];
  /** 面板分割线上方图标组提供者 (取首个返回非空配置的插件) */
  simples: Required<NavigatorResult>["simple"][];
  /** 面板分割线下方横排操作行提供者 (全部按优先级顺序渲染合并) */
  menus: Required<NavigatorResult>["menu"][];
  /** 获取当前块的转换项 (由源块类型插件预定义, 取首个返回非空列表的插件) */
  convert: (context: NavigatorContext) => NavigatorConvertItem[] | null;
  /** 插件数量, 用于缓存失效判断 */
  count: number;
};

export const EDITOR_NAV_PLUGIN_CACHE = new WeakMap<BlockEditor, NavPluginCache>();

/**
 * 获取 navigator 插件
 * - 以插件数量作为缓存 key, 插件集合变化时重建
 * @param editor 编辑器实例
 * @param extra 额外插件
 */
export const getNavigatorPlugins = (editor: BlockEditor, extra: NavigatorPlugin[]) => {
  const cache = EDITOR_NAV_PLUGIN_CACHE.get(editor);
  const count = editor.plugin.current.length + extra.length;
  if (cache && cache.count === count) return cache;
  const plugins = editor.plugin.current as unknown as NavigatorPlugin[];
  const navPlugins = plugins.filter(plugin => plugin.renderNavigator).concat(extra);
  navPlugins.sort((a, b) => (a[NAV_PRIORITY_KEY] || D_P) - (b[NAV_PRIORITY_KEY] || D_P));
  const res = navPlugins.map(plugin => plugin.renderNavigator());
  const icons = res.map(item => item.icon).filter(Boolean) as NavPluginCache["icons"];
  const simples = res.map(item => item.simple).filter(Boolean) as NavPluginCache["simples"];
  const menus = res.map(item => item.menu).filter(Boolean) as NavPluginCache["menus"];
  const convertFuncs = res
    .map(item => item.convert)
    .filter(Boolean) as Required<NavigatorResult>["convert"][];
  const convert = (context: NavigatorContext): NavigatorConvertItem[] | null => {
    for (const func of convertFuncs) {
      const items = func(context);
      if (items && items.length) return items;
    }
    return null;
  };
  const result = { icons, simples, menus, convert, count } as NavPluginCache;
  EDITOR_NAV_PLUGIN_CACHE.set(editor, result);
  return result;
};
