import { IconPlus } from "@arco-design/web-react/icon";

import type { NavigatorPlugin } from "../types";

/**
 * 空行 (文本为空) 默认图标插件
 * - 空行 hover 展示加号图标 (IconPlus, 与 DocEditor 的「在下方添加」一致)
 * - 点击后由 NavTrigger 展示「在下方添加」类型列表 (复用 BlockConvert 注册的块类型定义)
 */
export const EmptyLineNavPlugin: NavigatorPlugin = {
  __PRIORITY__renderNavigator: 1000,
  renderNavigator: () => ({
    simple: () => ({ el: <IconPlus /> }),
  }),
};
