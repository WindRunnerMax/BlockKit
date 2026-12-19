import { DEFAULT_PRIORITY as D_P } from "@block-kit/utils";
import type { BlockEditor } from "@block-kit/x-core";

import type { NavigatorPlugin, NavigatorResult } from "../types";
import { NAV_PRIORITY_KEY } from "../types";

export type NavPluginCache = {
  /** 非空行 hover 图标提供者 (取首个返回非空配置的插件, 兼容 icon 与 simple 两种写法) */
  icons: Required<NavigatorResult>["icon"][];
  /** hover 面板/菜单内容提供者 (全部按优先级顺序渲染合并) */
  menus: Required<NavigatorResult>["menu"][];
  /** 空行 simple 图标提供者 */
  simples: Required<NavigatorResult>["simple"][];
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
  // icon 与 simple 均视为 hover 图标来源: 优先 icon, 后 simple
  const icons = res
    .map(item => item.icon || (item.simple ? (ctx: never) => item.simple!(ctx) : void 0))
    .filter(Boolean) as NavPluginCache["icons"];
  const simples = res.map(item => item.simple).filter(Boolean) as NavPluginCache["simples"];
  const menus = res.map(item => item.menu).filter(Boolean) as NavPluginCache["menus"];
  const result = { icons, simples, menus, count } as NavPluginCache;
  EDITOR_NAV_PLUGIN_CACHE.set(editor, result);
  return result;
};
