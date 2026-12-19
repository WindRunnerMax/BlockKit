import { IconPlus } from "@arco-design/web-react/icon";

import type { NavigatorPlugin } from "../types";
import { isEmptyBlock } from "./actions";

/**
 * 空行默认插件
 * - icon: 空行 (文本为空) hover 块左侧的「+」小图标
 * - 面板的分割线上方图标组 / 分割线下方操作行分别由 simple / menu 插件提供
 */
export const EmptyLineNavPlugin: NavigatorPlugin = {
  __PRIORITY__renderNavigator: 1000,
  renderNavigator: () => ({
    icon: context => {
      const state = context.state;
      if (!isEmptyBlock(state)) return void 0;
      return { el: <IconPlus /> };
    },
  }),
};
